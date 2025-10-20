# Container Graph Architecture

## Overview

The Container Graph Architecture provides a comprehensive runtime discovery and topology mapping system for containerized workloads. It builds a directed graph representing containers, processes, and their relationships, integrating seamlessly with the existing hardware graph to provide a complete view of the system from hardware to application layer.

The graph architecture enables:

- Multi-runtime container discovery (Docker, containerd, CRI-O, Podman)
- Process-to-container mapping
- Resource constraint tracking
- Container-to-hardware affinity mapping
- Dynamic topology updates as containers start/stop

## Technical Architecture

### Graph Components

The container graph consists of several interconnected node types and relationships:

```mermaid
graph TB
    subgraph "Runtime Layer"
        CN[ContainerNode]
        PN[ProcessNode]
    end

    subgraph "Hardware Layer"
        CPU[CPUNode]
        MEM[MemoryNode]
        NUMA[NUMANode]
    end

    CN -->|Contains| PN
    PN -->|ContainedBy| CN
    CN -->|AffinityFor| CPU
    CN -->|AllocatedFrom| MEM
    CN -->|BoundTo| NUMA

    style CN fill:#f9f,stroke:#333,stroke-width:2px
    style PN fill:#bbf,stroke:#333,stroke-width:2px
```

## Graph Node Types

### ContainerNode

Represents a running container with comprehensive metadata and resource constraints.

```protobuf
// Source: https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/nodes.go#L30-L48
message ContainerNode {
    string container_id = 1;           // Unique container ID (full or short)
    ContainerRuntime runtime = 2;      // Docker, containerd, etc.
    CgroupVersion cgroup_version = 3;  // v1 or v2
    string cgroup_path = 4;            // Cgroup hierarchy path
    string image_name = 5;             // Container image name
    string image_tag = 6;              // Image tag/version
    map<string, string> labels = 7;    // Container labels

    // Resource limits
    int32 cpu_shares = 8;              // CPU shares (relative weight)
    int32 cpu_quota_us = 9;            // CPU quota in microseconds
    int32 cpu_period_us = 10;          // CPU period in microseconds
    uint64 memory_limit_bytes = 11;   // Memory limit in bytes
    string cpuset_cpus = 12;           // CPU affinity (e.g., "0-3,7")
    string cpuset_mems = 13;           // NUMA node affinity
}
```

**Source**: [`internal/containers/graph/nodes.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/nodes.go)

### ProcessNode

Represents a system process that may or may not be containerized.

```protobuf
message ProcessNode {
    int32 pid = 1;         // Process ID
    int32 ppid = 2;        // Parent process ID
    int32 pgid = 3;        // Process group ID
    int32 sid = 4;         // Session ID
    string command = 5;    // Process command name
    string cmdline = 6;    // Full command line
    string state = 7;      // Process state (R, S, D, Z, etc.)
}
```

**Source**: [`pkg/api/antimetal/runtime/v1/runtime.proto`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/pkg/api/antimetal/runtime/v1/runtime.proto)

## Relationship Types

### Runtime Relationships

The graph uses bidirectional relationships to enable efficient traversal:

| Relationship | Direction | Description |
|--------------|-----------|-------------|
| `Contains` | Container → Process | Container runs this process |
| `ContainedBy` | Process → Container | Process runs in this container |
| `ParentOf` | Process → Process | Parent-child process relationship |
| `ChildOf` | Process → Process | Child-parent process relationship |

**Source**: [`internal/containers/graph/relationships.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/relationships.go)

### Hardware Integration Relationships

| Relationship | Direction | Description |
|--------------|-----------|-------------|
| `AffinityFor` | Container → CPU | Container pinned to specific CPUs |
| `AllocatedFrom` | Container → Memory | Memory allocation constraints |
| `BoundTo` | Container → NUMA | NUMA node affinity |

## Graph Building Algorithm

The graph construction follows a multi-phase approach:

### 1. Discovery Phase

The discovery phase identifies all containers and processes on the system:

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/builder.go#L108-L130
func (b *Builder) BuildGraph(ctx context.Context, snapshot RuntimeSnapshot) error {
    containers := snapshot.GetContainers()
    processes := snapshot.GetProcesses()

    // Build process hierarchy first
    processMap := make(map[int32]*ProcessInfo)
    for _, proc := range processes {
        processMap[proc.PID] = &proc
    }

    // Create container nodes and relationships
    for _, container := range containers {
        containerNode, err := b.createContainerNode(&container)
        if err != nil {
            return err
        }
        b.store.AddResource(containerNode)
    }
}
```

### 2. Node Creation

Each discovered entity is converted into a graph node:

- **Container Discovery**: Scan runtime directories (`/var/run/docker`, `/run/containerd`, etc.)
- **Process Discovery**: Parse `/proc/[pid]/status` and `/proc/[pid]/cgroup`
- **Cgroup Mapping**: Link processes to containers via cgroup paths

### 3. Relationship Establishment

Relationships are established based on:

1. **Process Hierarchy**: PPID relationships create process trees
2. **Cgroup Membership**: Processes in same cgroup belong to same container
3. **Resource Constraints**: CPU/memory limits create hardware affinities

### 4. Update Strategies

The graph supports both full rebuilds and incremental updates:

| Strategy | Use Case | Performance |
|----------|----------|-------------|
| **Full Rebuild** | Initial discovery, periodic sync | O(n) where n = containers + processes |
| **Incremental** | Container start/stop events | O(1) per container event |
| **Differential** | Detect changes via filesystem monitoring | O(changed entities) |

## Integration with Hardware Graph

The container graph extends the hardware graph to provide a complete system view:

### Container-to-Hardware Mapping

```mermaid
graph LR
    subgraph "Application Layer"
        C1[Container A]
        C2[Container B]
    end

    subgraph "Hardware Layer"
        CPU0[CPU 0]
        CPU1[CPU 1]
        NUMA0[NUMA Node 0]
        MEM0[Memory Bank 0]
    end

    C1 -->|cpuset_cpus=0| CPU0
    C2 -->|cpuset_cpus=1| CPU1
    C1 -->|cpuset_mems=0| NUMA0
    C2 -->|memory_limit| MEM0
```

### CPU Affinity Tracking

Containers with CPU pinning (`cpuset.cpus`) create direct relationships to CPU nodes:

```go
// Example: Container pinned to CPUs 0-3
if container.CpusetCpus != "" {
    cpus := parseCPUSet(container.CpusetCpus) // "0-3" -> [0,1,2,3]
    for _, cpuID := range cpus {
        createAffinityRelationship(containerRef, cpuNodeRef(cpuID))
    }
}
```

### Memory and Resource Constraints

Memory limits and NUMA bindings create allocation relationships:

- **Memory Limits**: Link to memory nodes based on capacity
- **NUMA Affinity**: `cpuset.mems` creates NUMA node relationships
- **Memory Pressure**: Track which containers contribute to memory pressure

## Performance and Scalability

### Graph Size Considerations

| Entity Type | Typical Count | Node Size | Relationship Count |
|-------------|--------------|-----------|-------------------|
| Containers | 10-100 | ~500 bytes | 5-50 per container |
| Processes | 100-1000 | ~200 bytes | 2-3 per process |
| Relationships | 500-5000 | ~100 bytes | N/A |

**Typical System**:

- 50 containers × 500 bytes = 25 KB
- 500 processes × 200 bytes = 100 KB
- 2000 relationships × 100 bytes = 200 KB
- **Total**: ~325 KB in-memory

### Update Frequency

| Update Type | Frequency | Latency Target |
|-------------|-----------|----------------|
| Container Start/Stop | Event-driven | < 100ms |
| Process Changes | 1 Hz | < 50ms |
| Full Graph Rebuild | Every 60s | < 500ms |
| Hardware Changes | On demand | < 1s |

### Memory Usage

The graph uses efficient storage strategies:

1. **Node Deduplication**: Single instance per entity
2. **Relationship Indexing**: Bidirectional indexes for fast traversal
3. **Lazy Loading**: Load detailed metadata only when needed
4. **TTL Expiration**: Remove stale nodes after container termination

## Example Container Graph

### Typical Docker Container

```mermaid
graph TD
    subgraph "Container: nginx-web"
        C[ContainerNode<br/>ID: d4f5g6h7<br/>Runtime: Docker]
        P1[ProcessNode<br/>PID: 1234<br/>CMD: nginx-master]
        P2[ProcessNode<br/>PID: 1235<br/>CMD: nginx-worker]
        P3[ProcessNode<br/>PID: 1236<br/>CMD: nginx-worker]
    end

    subgraph "Hardware"
        CPU0[CPU 0]
        CPU1[CPU 1]
        NUMA[NUMA Node 0]
        MEM[Memory: 2GB Limit]
    end

    C -->|Contains| P1
    C -->|Contains| P2
    C -->|Contains| P3
    P1 -->|ParentOf| P2
    P1 -->|ParentOf| P3

    C -->|AffinityFor| CPU0
    C -->|AffinityFor| CPU1
    C -->|BoundTo| NUMA
    C -->|AllocatedFrom| MEM
```

### Kubernetes Pod Example

```mermaid
graph TD
    subgraph "Pod: web-app"
        C1[Container: app<br/>Runtime: containerd]
        C2[Container: sidecar<br/>Runtime: containerd]
        P1[Process: java]
        P2[Process: envoy]
    end

    C1 -->|Contains| P1
    C2 -->|Contains| P2
    C1 -->|SharesWith| C2
```

## Code Implementation

### Key Components

| Component | File | Purpose |
|-----------|------|---------|
| **Builder** | [`internal/containers/graph/builder.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/builder.go) | Graph construction orchestration |
| **Nodes** | [`internal/containers/graph/nodes.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/nodes.go) | Node type definitions |
| **Relationships** | [`internal/containers/graph/relationships.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/relationships.go) | Relationship creation |
| **Manager** | [`internal/containers/manager.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/manager.go) | Integration with resource store |

### Usage Example

```go
// Create graph builder
builder := containergraph.NewBuilder(logger, resourceStore)

// Get runtime snapshot
snapshot := discovery.GetSnapshot()

// Build graph
err := builder.BuildGraph(ctx, snapshot)
if err != nil {
    return fmt.Errorf("failed to build container graph: %w", err)
}

// Query relationships
containers := store.GetResourcesByType(typeContainer)
for _, container := range containers {
    processes := store.GetRelated(container, "Contains")
    fmt.Printf("Container %s runs %d processes\n",
               container.Name, len(processes))
}
```

## Comparison with Hardware Graph

| Aspect | Hardware Graph | Container Graph |
|--------|---------------|-----------------|
| **Discovery** | Static, boot-time | Dynamic, runtime |
| **Update Frequency** | Rare (hardware changes) | Frequent (container lifecycle) |
| **Node Count** | 10s-100s | 100s-1000s |
| **Relationship Types** | Physical connections | Logical associations |
| **Data Sources** | DMI, sysfs, PCI | /proc, cgroup, runtime APIs |
| **Persistence** | Long-lived | Ephemeral |

### Unified Graph Benefits

The combination of hardware and container graphs enables:

1. **Complete Observability**: From hardware to application
2. **Resource Optimization**: Understand actual vs allocated resources
3. **Performance Analysis**: Correlate application issues with hardware
4. **Capacity Planning**: Track resource utilization patterns
5. **Troubleshooting**: Trace issues from container to hardware

## Configuration

### Builder Configuration

```go
type BuilderConfig struct {
    // Discovery settings
    DiscoveryInterval time.Duration // How often to rebuild graph

    // Runtime paths
    DockerSocket      string // Default: /var/run/docker.sock
    ContainerdSocket  string // Default: /run/containerd/containerd.sock

    // Performance tuning
    MaxNodes          int    // Maximum nodes to track
    MaxRelationships  int    // Maximum relationships

    // Feature flags
    EnableProcessTree bool   // Build full process hierarchy
    EnableHardwareMap bool   // Create hardware relationships
}
```

### Integration Points

The container graph integrates with:

- **Resource Store**: Persistent storage of nodes and relationships
- **Event Router**: Publishes graph change events
- **Metrics Pipeline**: Exports topology metrics
- **Cgroup Collectors**: Correlates metrics with containers

## Common Patterns

### Finding Container Processes

```go
// Get all processes for a container
func GetContainerProcesses(store Store, containerID string) []*ProcessNode {
    container := store.GetResource("Container", containerID)
    relationships := store.GetRelationships(container, nil, "Contains")

    processes := make([]*ProcessNode, 0, len(relationships))
    for _, rel := range relationships {
        if proc, ok := rel.Object.(*ProcessNode); ok {
            processes = append(processes, proc)
        }
    }
    return processes
}
```

### Container Resource Usage

```go
// Calculate total CPU allocation for containers
func GetTotalCPUAllocation(store Store) float64 {
    containers := store.GetResourcesByType("ContainerNode")

    totalCPUs := 0.0
    for _, container := range containers {
        if c, ok := container.(*ContainerNode); ok {
            if c.CpuQuotaUs > 0 && c.CpuPeriodUs > 0 {
                cpus := float64(c.CpuQuotaUs) / float64(c.CpuPeriodUs)
                totalCPUs += cpus
            }
        }
    }
    return totalCPUs
}
```

## Future Enhancements

### Planned Features

1. **Network Graph Integration**: Container network topology
2. **Storage Relationships**: Volume and mount point tracking
3. **Service Mesh Mapping**: Envoy/Istio sidecar relationships
4. **GPU Assignment**: Container-to-GPU device mapping
5. **Real-time Updates**: inotify-based container detection

### Optimization Opportunities

- **Graph Compression**: Reduce memory footprint for large clusters
- **Incremental Sync**: Minimize discovery overhead
- **Caching Layer**: Cache frequently accessed relationships
- **Query Optimization**: Specialized indexes for common queries

## Related Documentation

- [Hardware Discovery](Hardware-Discovery) - Hardware graph architecture
- [Container Runtime Discovery](Container-Runtime-Discovery) - Runtime detection details
- [Container Monitoring](Container-Monitoring) - Container metrics collection
- [Resource Store](Resource-Store) - Graph storage backend
- [Runtime Discovery](Runtime-Discovery) - Process and container discovery
