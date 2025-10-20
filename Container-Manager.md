# Container Manager

The Container Manager (`internal/containers`) coordinates runtime discovery of containers and processes, building a comprehensive topology graph of runtime resources and their relationships.

## Overview

The Container Manager discovers containers across multiple runtime environments (Docker, containerd, CRI-O, Podman) and correlates them with processes to build a complete runtime topology. It works alongside the Hardware Manager to provide full system visibility.

**Key Features:**

- **Automatic Runtime Detection**: Discovers Docker, containerd, CRI-O, and Podman containers without configuration
- **Process Correlation**: Maps processes to containers via cgroup membership
- **Resource Limit Tracking**: Extracts CPU, memory, and cpuset limits from cgroups
- **Graph-Based Topology**: Builds relationships between containers, processes, and hardware resources
- **Periodic Discovery**: Refreshes container state at configurable intervals

## Architecture

```mermaid
graph TD
    CM["Container Manager<br>internal/containers"]
    DISC["Container Discovery<br>pkg/containers"]
    GB["Graph Builder<br>internal/containers/graph"]
    PM["Performance Manager<br>Optional"]
    RS["Resource Store<br>internal/resource/store"]

    DOCKER[Docker Runtime]
    CONTAINERD[containerd Runtime]
    CRIO[CRI-O Runtime]
    PODMAN[Podman Runtime]

    CGROUP[Cgroup Filesystem]
    PROC["/proc Filesystem"]

    CM -->|Uses| DISC
    CM -->|Uses| GB
    CM -->|Process Data| PM
    GB -->|Store Resources| RS

    DISC -->|Read| CGROUP
    DISC -->|Read| PROC
    DISC -->|Detect| DOCKER
    DISC -->|Detect| CONTAINERD
    DISC -->|Detect| CRIO
    DISC -->|Detect| PODMAN
```

## Key Components

### Manager Structure

```go
type Manager struct {
    logger      logr.Logger
    store       resource.Store
    perfManager *perfmanager.Manager  // Optional
    builder     *graph.Builder
    discovery   *pkgcontainers.Discovery

    interval   time.Duration
    lastUpdate time.Time
    mu         sync.RWMutex

    metrics    *DiscoveryMetrics
}
```

### Discovery Metrics

Tracks performance and health of discovery operations:

```go
type DiscoveryMetrics struct {
    LastDiscoveryDuration  time.Duration
    LastContainerCount     int
    LastProcessCount       int
    LastDiscoveryErrors    int
    TotalDiscoveries       uint64
    TotalDiscoveryErrors   uint64
    LastDiscoveryTimestamp time.Time
}
```

## Container Discovery

The discovery component (`pkg/containers`) provides runtime-agnostic container discovery:

### Features

- **Multi-Runtime Support**: Docker, containerd, CRI-O, Podman
- **Cgroup-Based Discovery**: Works without runtime APIs
- **Version Detection**: Automatic cgroup v1/v2 detection
- **Zero Configuration**: No runtime configuration required
- **Graceful Degradation**: Continues with available data on errors

### Discovery Process

1. **Runtime Detection**: Identify available container runtimes
2. **Cgroup Scanning**: Traverse cgroup hierarchy for containers
3. **Container Metadata**: Extract container ID, runtime, limits
4. **Process Correlation**: Map processes to containers via cgroups
5. **Resource Limits**: Extract CPU, memory, and other limits

### Implementation Details

The discovery flow follows this sequence:

```mermaid
sequenceDiagram
    participant M as Manager
    participant D as Discovery
    participant CG as Cgroup Parser
    participant P as Process Collector
    participant GB as Graph Builder
    participant S as Resource Store

    M->>D: Discover()
    D->>CG: Parse cgroup hierarchy
    CG-->>D: Container list with limits
    M->>P: GetProcessSnapshot()
    P-->>M: Process stats
    M->>GB: BuildRuntimeGraph(snapshot)
    GB->>S: Store container resources
    GB->>S: Store process resources
    GB->>S: Create relationships
```

**Source**: [`internal/containers/manager.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/manager.go)

### Container Information

```go
type ContainerInfo struct {
    ID            string
    Runtime       runtimev1.ContainerRuntime
    CgroupVersion int
    CgroupPath    string
    ImageName     string
    ImageTag      string
    Labels        map[string]string

    // Resource limits
    CPUShares        *int32
    CPUQuotaUs       *int32
    CPUPeriodUs      *int32
    MemoryLimitBytes *uint64
    CpusetCpus       string
    CpusetMems       string
}
```

## Graph Building

The Graph Builder (`internal/containers/graph`) creates topology relationships:

### Resource Types Created

1. **Container Resources**
   - Type: `antimetal.runtime.v1.Container`
   - Attributes: Runtime, image, labels, limits
   - Namespace: Node-specific
   - Resource Reference: `runtime.Container.<node>.<container_id>`

2. **Process Resources**
   - Type: `antimetal.runtime.v1.Process`
   - Attributes: PID, command, user, stats
   - Namespace: Container or node
   - Resource Reference: `runtime.Process.<namespace>.<pid>`

### Relationships Built

```mermaid
graph LR
    NODE[Node]
    CONTAINER[Container]
    PROCESS[Process]
    CPU[CPU Core]
    MEMORY[Memory]

    NODE -->|hosts| CONTAINER
    CONTAINER -->|runs| PROCESS
    PROCESS -->|uses| CPU
    PROCESS -->|uses| MEMORY
    CONTAINER -->|limited_to| CPU
    CONTAINER -->|limited_to| MEMORY
```

### Graph Builder Implementation

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/builder.go#L59-L102
func (b *Builder) BuildRuntimeGraph(ctx context.Context, snapshot RuntimeSnapshot) error {
    start := time.Now()

    // Create and update container resources
    for _, container := range snapshot.GetContainers() {
        if err := b.createOrUpdateContainer(container); err != nil {
            b.logger.Error(err, "Failed to create/update container",
                "containerID", container.ID)
            continue
        }
    }

    // Create and update process resources
    if snapshot.ProcessStats != nil {
        for _, process := range snapshot.ProcessStats.Processes {
            if err := b.createOrUpdateProcess(process, snapshot.GetContainers()); err != nil {
                b.logger.V(2).Info("Failed to create/update process",
                    "pid", process.PID, "error", err)
                continue
            }
        }
    }

    b.logger.V(1).Info("Runtime graph built",
        "containers", len(snapshot.GetContainers()),
        "processes", len(snapshot.ProcessStats.Processes),
        "duration", time.Since(start))

    return nil
}
```

## Runtime Snapshot

The manager collects periodic snapshots of runtime state:

```go
type RuntimeSnapshot struct {
    Timestamp    time.Time
    Containers   []pkgcontainers.Container
    ProcessStats *performance.ProcessSnapshot
}
```

### Snapshot Collection

1. **Discovery Phase**: Discover all containers
2. **Process Collection**: Get process information (if perf manager available)
3. **Correlation**: Match processes to containers
4. **Graph Update**: Build/update topology graph
5. **Metrics Update**: Record discovery metrics

## Integration Points

### With Hardware Manager

- Shares the same resource store
- Container resources linked to hardware resources
- CPU/memory limits correlate with hardware topology

### With Performance Manager

- Optional integration for process metrics
- If unavailable, continues with basic process info
- Process performance data enriches topology

### With Resource Store

- All resources stored as RDF triplets
- Relationships enable complex queries
- Event-driven updates notify consumers

## Lifecycle Management

### Startup

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/manager.go#L52-L73
func NewManager(logger logr.Logger, config ManagerConfig) (*Manager, error) {
    discovery, err := pkgcontainers.NewDiscovery(
        pkgcontainers.WithLogger(logger),
    )
    if err != nil {
        return nil, fmt.Errorf("failed to create container discovery: %w", err)
    }

    builder := graph.NewBuilder(logger, config.Store)

    return &Manager{
        logger:      logger.WithName("container-manager"),
        store:       config.Store,
        perfManager: config.PerformanceManager,
        builder:     builder,
        discovery:   discovery,
        interval:    config.UpdateInterval,
        metrics:     &DiscoveryMetrics{},
    }, nil
}
```

### Update Loop

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/manager.go#L76-L96
func (m *Manager) Start(ctx context.Context) error {
    m.logger.Info("Starting container manager", "interval", m.interval)

    ticker := time.NewTicker(m.interval)
    defer ticker.Stop()

    // Initial discovery
    if err := m.performDiscovery(ctx); err != nil {
        m.logger.Error(err, "Initial container discovery failed")
    }

    for {
        select {
        case <-ticker.C:
            if err := m.performDiscovery(ctx); err != nil {
                m.logger.Error(err, "Container discovery failed")
            }
        case <-ctx.Done():
            m.logger.Info("Shutting down container manager")
            return ctx.Err()
        }
    }
}
```

## Configuration

### Command-Line Flags

```bash
--containers-update-interval=30s  # Discovery interval (default: 30s)
--enable-container-discovery       # Enable container discovery (default: true)
```

### Manager Configuration

```go
type ManagerConfig struct {
    UpdateInterval     time.Duration
    Store              resource.Store
    PerformanceManager *perfmanager.Manager  // Optional
    CgroupPath         string                // Custom cgroup root
}
```

## Error Handling

### Discovery Errors

- **Partial Data**: Continue with available containers
- **Permission Issues**: Log and skip inaccessible cgroups
- **Runtime Errors**: Fall back to cgroup-based discovery
- **Process Errors**: Continue without process data

### Recovery Strategy

1. Log errors with context
2. Update error metrics
3. Continue with partial data
4. Retry on next interval
5. Never crash the manager

## Performance Considerations

### Optimization Strategies

1. **Caching**: Cache runtime detection results between discovery cycles
2. **Incremental Updates**: Only update changed containers (planned enhancement)
3. **Batch Operations**: Batch resource store updates for efficiency
4. **Concurrent Discovery**: Parallelize runtime discovery operations

### Performance Metrics

From the implementation (`internal/containers/manager.go`):

```go
type DiscoveryMetrics struct {
    LastDiscoveryDuration  time.Duration  // Time for last discovery
    LastContainerCount     int            // Containers found
    LastProcessCount       int            // Processes mapped
    LastDiscoveryErrors    int            // Errors in last run
    TotalDiscoveries       uint64         // Total discovery runs
    TotalDiscoveryErrors   uint64         // Cumulative errors
}
```

### Benchmarks

```go
// Typical performance characteristics:
// 10 containers: ~5ms discovery time
// 100 containers: ~50ms discovery time
// 1000 containers: ~500ms discovery time
// Memory overhead: ~1KB per container + ~200B per process
```

## Testing

### Unit Tests

- Mock discovery for predictable testing
- Graph builder relationship tests
- Error handling scenarios
- Metrics calculation tests

### Integration Tests

- Real cgroup filesystem tests
- Multi-runtime discovery tests
- Large-scale container scenarios
- Performance regression tests

## Monitoring

### Metrics Exposed

- `discovery_duration_seconds`: Time to complete discovery
- `containers_discovered_total`: Number of containers found
- `processes_discovered_total`: Number of processes found
- `discovery_errors_total`: Count of discovery errors
- `last_discovery_timestamp`: When last discovery occurred

### Health Checks

- Discovery age check (alert if too old)
- Error rate monitoring
- Container count stability
- Process correlation rate

## Common Issues

### No Containers Found

1. Check cgroup mount: `/sys/fs/cgroup`
2. Verify permissions to read cgroups
3. Ensure containers are running
4. Check runtime detection

### Missing Process Data

1. Performance manager may be disabled
2. Check `/proc` access permissions
3. Verify process collector is registered

### High CPU Usage

1. Reduce update interval
2. Check for cgroup hierarchy depth
3. Enable incremental updates
4. Profile discovery operation

## Future Enhancements

- **Incremental Discovery**: Only detect changes
- **Runtime API Integration**: Optional runtime API usage
- **Pod-Level Grouping**: Kubernetes pod awareness
- **Network Namespace Mapping**: Container network topology
- **Storage Volume Tracking**: Container volume relationships

## Source Code

- **Manager**: [`internal/containers/manager.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/manager.go)
- **Graph Builder**: [`internal/containers/graph/builder.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/internal/containers/graph/builder.go)
- **Discovery**: [`pkg/containers/discovery.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/pkg/containers/discovery.go)
- **Types**: [`pkg/containers/types.go`](https://github.com/antimetal/system-agent/blob/331f67e13d07cc16189dfc7c87c3ccb61758319d/pkg/containers/types.go)

## Related Documentation

- [Container Runtime Discovery](Container-Runtime-Discovery) - Detailed runtime detection algorithms
- [Container Graph Architecture](Container-Graph-Architecture) - Graph building and relationship management
- [Container Monitoring](Container-Monitoring) - Container metrics collection
- [Cgroup Overview](Cgroup/Overview) - Cgroup implementation details
- [Process Collector](Process-Collector) - Process-to-container mapping integration
- [Hardware Discovery](Hardware-Discovery) - Hardware topology integration
- [Architecture Overview](Architecture-Overview) - System architecture
