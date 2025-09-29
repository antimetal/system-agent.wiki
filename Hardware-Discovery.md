# Hardware Discovery

## Overview

The Hardware Graph feature adds hardware configuration discovery and graph representation to the Antimetal Agent, enabling physical and virtual hardware resources to be represented as nodes and relationships in "The Graph" alongside Kubernetes and cloud resources.

## Architecture

### Components

```
┌─────────────────────────────────────────────────────────────┐
│                     Performance Collectors                  │
│  (CPUInfo, MemoryInfo, DiskInfo, NetworkInfo, Process)      │
└──────────────────────┬──────────────────────────────────────┘
                       │ Collect hardware & runtime data
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    Hardware Manager                         │
│  - Owns collection orchestration                            │
│  - Direct collector creation and management                 │
│  - Periodic collection scheduling                           │
│  - Snapshot aggregation                                     │
└──────────────────────┬──────────────────────────────────────┘
                       │ Hardware snapshot
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                Hardware Graph Builder                       │
│  - Converts collector data to graph nodes                   │
│  - Creates RDF triplet relationships                        │
│  - Platform-specific machine ID handling                    │
└──────────────────────┬──────────────────────────────────────┘
                       │ Resources & Relationships
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                Container Graph Builder                      │
│  - Maps containers to cgroup hierarchies                    │
│  - Creates pod/container relationships                      │
│  - Links containers to processes                            │
└──────────────────────┬──────────────────────────────────────┘
                       │ Container Resources & Relationships
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                    Resource Store                           │
│   (BadgerDB - stores nodes and relationships)               │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Hardware Manager** receives CollectionConfig from main.go at startup
2. **CollectionConfig** includes NodeName and ClusterName from environment package
3. **Hardware Manager** creates and manages Performance collectors directly
4. **Performance collectors** read from `/proc` and `/sys` filesystems
5. **Hardware Manager** orchestrates periodic collection (default: 5 minutes)
6. **Hardware Graph Builder** transforms raw data into graph nodes and relationships
7. **Container Graph Builder** processes container runtime information
8. **Resource Store** persists the hardware and container graphs using RDF triplets

## Hardware Ontology

### Complete Hardware Graph Diagram

```mermaid
graph TB
    %% Node Style Definitions
    classDef systemNode fill:#e1f5fe,stroke:#01579b,stroke-width:3px
    classDef cpuNode fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
    classDef memoryNode fill:#e8f5e8,stroke:#1b5e20,stroke-width:2px
    classDef storageNode fill:#fff3e0,stroke:#e65100,stroke-width:2px
    classDef networkNode fill:#fce4ec,stroke:#880e4f,stroke-width:2px
    classDef numaNode fill:#f1f8e9,stroke:#33691e,stroke-width:2px
    
    %% System Root
    SYS["SystemNode<br/>📟 hostname<br/>🏗️ x86_64<br/>⏰ boot_time<br/>🐧 Linux 6.8"]
    
    %% CPU Topology
    PKG0["CPUPackageNode<br/>🔧 socket-0<br/>⚡ Intel Xeon<br/>💾 36MB Cache<br/>🧮 8C/16T"]
    PKG1["CPUPackageNode<br/>🔧 socket-1<br/>⚡ Intel Xeon<br/>💾 36MB Cache<br/>🧮 8C/16T"]
    
    CORE0["CPUCoreNode<br/>🎯 core-0<br/>📊 3.2GHz"]
    CORE1["CPUCoreNode<br/>🎯 core-1<br/>📊 3.2GHz"]
    CORE8["CPUCoreNode<br/>🎯 core-8<br/>📊 3.2GHz"]
    CORE9["CPUCoreNode<br/>🎯 core-9<br/>📊 3.2GHz"]
    
    %% Memory Topology
    MEM["MemoryModuleNode<br/>💾 64GB Total<br/>🧠 NUMA Enabled<br/>⚖️ Balancing: Yes"]
    
    NUMA0["NUMANode<br/>🏷️ node-0<br/>💾 32GB<br/>🧮 CPUs: 0-7<br/>📏 [10,20]"]
    NUMA1["NUMANode<br/>🏷️ node-1<br/>💾 32GB<br/>🧮 CPUs: 8-15<br/>📏 [20,10]"]
    
    %% Storage Topology
    NVME["DiskDeviceNode<br/>💿 nvme0n1<br/>📦 1TB Samsung<br/>⚡ SSD (NVMe)<br/>🎯 4KB blocks"]
    SATA["DiskDeviceNode<br/>💿 sda<br/>📦 4TB Seagate<br/>🔄 HDD (SATA)<br/>🎯 512B blocks"]
    
    NVME_P1["DiskPartitionNode<br/>📁 nvme0n1p1<br/>📊 100GB<br/>🎯 sector 2048"]
    NVME_P2["DiskPartitionNode<br/>📁 nvme0n1p2<br/>📊 900GB<br/>🎯 sector 204800"]
    SATA_P1["DiskPartitionNode<br/>📁 sda1<br/>📊 4TB<br/>🎯 sector 2048"]
    
    %% Network Topology
    ETH0["NetworkInterfaceNode<br/>🌐 eth0<br/>🔗 10Gbps<br/>📶 Full Duplex<br/>🚀 ena driver"]
    ETH1["NetworkInterfaceNode<br/>🌐 eth1<br/>🔗 10Gbps<br/>📶 Full Duplex<br/>🚀 ena driver"]
    
    %% Containment Relationships (Contains)
    SYS -->|"Contains<br/>(physical)"| PKG0
    SYS -->|"Contains<br/>(physical)"| PKG1
    SYS -->|"Contains<br/>(physical)"| MEM
    SYS -->|"Contains<br/>(logical)"| NUMA0
    SYS -->|"Contains<br/>(logical)"| NUMA1
    SYS -->|"Contains<br/>(physical)"| NVME
    SYS -->|"Contains<br/>(physical)"| SATA
    SYS -->|"Contains<br/>(physical)"| ETH0
    SYS -->|"Contains<br/>(physical)"| ETH1
    
    PKG0 -->|"Contains<br/>(physical)"| CORE0
    PKG0 -->|"Contains<br/>(physical)"| CORE1
    PKG1 -->|"Contains<br/>(physical)"| CORE8
    PKG1 -->|"Contains<br/>(physical)"| CORE9
    
    NVME -->|"Contains<br/>(partition)"| NVME_P1
    NVME -->|"Contains<br/>(partition)"| NVME_P2
    SATA -->|"Contains<br/>(partition)"| SATA_P1
    
    %% NUMA Affinity Relationships
    MEM -.->|"NUMAAffinity<br/>node-0"| NUMA0
    MEM -.->|"NUMAAffinity<br/>node-1"| NUMA1
    
    %% Socket Sharing Relationships (CPU cores on same socket)
    CORE0 <-.->|"SharesSocket<br/>socket-0"| CORE1
    CORE8 <-.->|"SharesSocket<br/>socket-1"| CORE9
    
    %% NUMA Distance Relationships (between NUMA nodes)
    NUMA0 <-.->|"NUMADistance<br/>local: 10<br/>remote: 20"| NUMA1
    
    %% Bus Connection Relationships
    NVME -.->|"ConnectedTo<br/>NVMe bus"| SYS
    SATA -.->|"ConnectedTo<br/>SATA bus"| SYS
    ETH0 -.->|"ConnectedTo<br/>PCI bus"| SYS
    ETH1 -.->|"ConnectedTo<br/>PCI bus"| SYS
    
    %% Apply Styles
    class SYS systemNode
    class PKG0,PKG1,CORE0,CORE1,CORE8,CORE9 cpuNode
    class MEM,NUMA0,NUMA1 memoryNode
    class NVME,SATA,NVME_P1,NVME_P2,SATA_P1 storageNode
    class ETH0,ETH1 networkNode
```

### Relationship Types in the Diagram

| Relationship Type | Visual Style | Description | Examples |
|------------------|--------------|-------------|----------|
| **Contains** | Solid arrow | Hierarchical containment relationships | System → CPU Package → CPU Core<br/>Disk Device → Partition |
| **NUMAAffinity** | Dotted arrow | Memory/CPU affinity to NUMA nodes | Memory Module → NUMA Node |
| **SharesSocket** | Bidirectional dotted | CPU cores sharing physical sockets | Core-0 ↔ Core-1 (same socket) |
| **NUMADistance** | Bidirectional dotted | Distance metrics between NUMA nodes | NUMA-0 ↔ NUMA-1 (distance: 20) |
| **ConnectedTo** | Dotted arrow | Hardware bus connections | Disk → System (via NVMe bus)<br/>Network → System (via PCI bus) |

### Node Types

#### SystemNode

Root node representing the physical or virtual machine.

**Properties:**

- `hostname`: System hostname
- `architecture`: CPU architecture (x86_64, arm64)
- `boot_time`: System boot timestamp
- `kernel_version`: Kernel version string
- `os_info`: Operating system information

#### CPUPackageNode

Represents a physical CPU socket/package.

**Properties:**

- `socket_id`: Physical package ID
- `vendor_id`: CPU vendor (GenuineIntel, AuthenticAMD)
- `model_name`: Full CPU model name
- `cpu_family`: CPU family number
- `model`: Model number
- `stepping`: Stepping revision
- `microcode`: Microcode version
- `cache_size`: Cache size string
- `physical_cores`: Number of physical cores
- `logical_cores`: Number of logical cores (with hyperthreading)

#### CPUCoreNode

Individual CPU core within a package.

**Properties:**

- `processor_id`: Logical CPU number
- `core_id`: Physical core ID
- `physical_id`: Parent package ID
- `frequency_mhz`: Current frequency
- `siblings`: Number of sibling threads

#### MemoryModuleNode

System memory configuration.

**Properties:**

- `total_bytes`: Total system memory
- `numa_enabled`: NUMA support status
- `numa_balancing_available`: NUMA balancing availability
- `numa_node_count`: Number of NUMA nodes

#### NUMANode

NUMA memory node for systems with non-uniform memory access.

**Properties:**

- `node_id`: NUMA node identifier
- `total_bytes`: Memory in this NUMA node
- `cpus`: CPU cores assigned to this node
- `distances`: Distance metrics to other nodes

#### DiskDeviceNode

Physical storage device.

**Properties:**

- `device`: Device name (sda, nvme0n1)
- `model`: Model identifier
- `vendor`: Manufacturer
- `size_bytes`: Total capacity
- `rotational`: HDD (true) or SSD (false)
- `block_size`: Logical block size
- `physical_block_size`: Physical block size
- `scheduler`: I/O scheduler
- `queue_depth`: Queue depth

#### DiskPartitionNode

Disk partition on a storage device.

**Properties:**

- `name`: Partition name (sda1, nvme0n1p1)
- `parent_device`: Parent disk device
- `size_bytes`: Partition size
- `start_sector`: Starting sector

#### NetworkInterfaceNode

Network adapter/interface.

**Properties:**

- `interface`: Interface name (eth0, wlan0)
- `mac_address`: Hardware MAC address
- `speed`: Link speed in Mbps
- `duplex`: Duplex mode (full/half)
- `mtu`: Maximum transmission unit
- `driver`: Driver name
- `type`: Interface type (ethernet, wireless, loopback)
- `oper_state`: Operational state
- `carrier`: Carrier detection status

### Relationship Types

#### ContainsPredicate

Hierarchical containment relationship.

**Properties:**

- `type`: Containment type (physical, logical, partition)

**Usage:**

- System → CPU Package (physical)
- CPU Package → CPU Core (physical)
- System → Memory Module (physical)
- System → Disk Device (physical)
- Disk Device → Partition (partition)
- System → Network Interface (physical)

#### NUMAAffinityPredicate

NUMA node affinity relationships.

**Properties:**

- `node_id`: NUMA node identifier
- `distance`: Distance metric (optional)

**Usage:**

- Memory Module → NUMA Node
- CPU Core → NUMA Node

#### SocketSharingPredicate

CPU cores sharing a physical socket.

**Properties:**

- `physical_id`: Physical package ID
- `socket_id`: Socket identifier

**Usage:**

- CPU Core ↔ CPU Core (same socket)

#### BusConnectionPredicate

Hardware bus connections (future use).

**Properties:**

- `bus_type`: Bus type (pci, usb, sata, nvme)
- `bus_address`: Bus address (optional)

## Example Graph Structure

```
SystemNode (node-01.example.com)
├── [Contains:physical] → CPUPackageNode (socket-0)
│   ├── [Contains:physical] → CPUCoreNode (core-0)
│   ├── [Contains:physical] → CPUCoreNode (core-1)
│   ├── [Contains:physical] → CPUCoreNode (core-2)
│   └── [Contains:physical] → CPUCoreNode (core-3)
├── [Contains:physical] → CPUPackageNode (socket-1)
│   ├── [Contains:physical] → CPUCoreNode (core-4)
│   ├── [Contains:physical] → CPUCoreNode (core-5)
│   ├── [Contains:physical] → CPUCoreNode (core-6)
│   └── [Contains:physical] → CPUCoreNode (core-7)
├── [Contains:physical] → MemoryModuleNode (64GB)
│   ├── [NUMAAffinity:node-0] → NUMANode (node-0, 32GB)
│   └── [NUMAAffinity:node-1] → NUMANode (node-1, 32GB)
├── [Contains:logical] → NUMANode (node-0)
├── [Contains:logical] → NUMANode (node-1)
├── [Contains:physical] → DiskDeviceNode (nvme0n1, 1TB)
│   ├── [Contains:partition] → DiskPartitionNode (nvme0n1p1, 100GB)
│   └── [Contains:partition] → DiskPartitionNode (nvme0n1p2, 900GB)
├── [Contains:physical] → DiskDeviceNode (sda, 4TB)
│   └── [Contains:partition] → DiskPartitionNode (sda1, 4TB)
├── [Contains:physical] → NetworkInterfaceNode (eth0, 10Gbps)
└── [Contains:physical] → NetworkInterfaceNode (eth1, 10Gbps)
```

## Container Discovery

### Overview

The Container Graph Builder creates a comprehensive representation of the container runtime environment, mapping containers to their cgroup hierarchies and establishing relationships with pods, namespaces, and processes.

<!-- Source: https://github.com/antimetal/system-agent/blob/abc6d12a45ac9c98a27a5a4e98ea8f6caa658806/internal/containers/graph/builder.go -->

### Container Graph Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Container Runtime                        │
│           (Docker, containerd, CRI-O)                       │
└──────────────────────┬──────────────────────────────────────┘
                       │ Container metadata
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                  Container Discovery                        │
│  - Cgroup v1/v2 detection                                   │
│  - Container ID extraction                                  │
│  - Resource limits parsing                                  │
└──────────────────────┬──────────────────────────────────────┘
                       │ Container info
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                Container Graph Builder                      │
│  - Creates container nodes                                  │
│  - Maps pod relationships                                   │
│  - Links to process nodes                                   │
│  - CPU/Memory affinity mapping                              │
└──────────────────────┬──────────────────────────────────────┘
                       │ Graph representation
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                     Resource Store                          │
└─────────────────────────────────────────────────────────────┘
```

### Container Node Types

#### ContainerNode

Represents a running container with its resource constraints and metadata:

<!-- Source: https://github.com/antimetal/system-agent/blob/abc6d12a45ac9c98a27a5a4e98ea8f6caa658806/internal/containers/graph/nodes.go -->

```protobuf
message ContainerNode {
    string container_id = 1;
    string runtime = 2;        // docker, containerd, cri-o
    string image_name = 3;
    string image_tag = 4;
    int32 cgroup_version = 5;  // 1 or 2
    string cgroup_path = 6;
    
    // Resource limits
    int32 cpu_shares = 7;
    int32 cpu_quota_us = 8;
    int32 cpu_period_us = 9;
    uint64 memory_limit_bytes = 10;
    string cpuset_cpus = 11;   // "0-3,8-11"
    string cpuset_mems = 12;   // NUMA nodes
    
    // Kubernetes metadata
    map<string, string> labels = 13;
}
```

#### PodNode

Represents a Kubernetes pod containing one or more containers:

```protobuf
message PodNode {
    string pod_uid = 1;
    string pod_name = 2;
    string namespace = 3;
    map<string, string> labels = 4;
    map<string, string> annotations = 5;
}
```

### Container Relationships

#### Pod to Container

Links pods to their constituent containers:

<!-- Source: https://github.com/antimetal/system-agent/blob/abc6d12a45ac9c98a27a5a4e98ea8f6caa658806/internal/containers/graph/relationships.go -->

```
PodNode --[Contains]--> ContainerNode
```

#### Container to Process

Maps containers to their running processes:

```
ContainerNode --[Runs]--> ProcessNode
```

#### Container to CPU

Maps containers with CPU affinity to specific CPU cores:

```
ContainerNode --[AffinityTo]--> CPUCoreNode
```

#### Container to NUMA

Maps containers with NUMA affinity:

```
ContainerNode --[NUMABound]--> NUMANode
```

### Cgroup Discovery

The system supports both cgroup v1 and v2 hierarchies:

#### Cgroup v1 Path Structure

```
/sys/fs/cgroup/
├── cpu/
│   └── kubepods/
│       └── pod<uid>/
│           └── <container-id>/
├── memory/
│   └── kubepods/
│       └── pod<uid>/
│           └── <container-id>/
└── cpuset/
    └── kubepods/
        └── pod<uid>/
            └── <container-id>/
```

#### Cgroup v2 Path Structure

```
/sys/fs/cgroup/
└── kubepods.slice/
    └── kubepods-pod<uid>.slice/
        └── cri-containerd-<container-id>.scope/
```

### Container Metrics Collection

The Container Graph Builder collects:

1. **Resource Limits**
   - CPU shares, quota, and period
   - Memory limits and soft limits
   - CPU and NUMA affinity (cpuset)

2. **Runtime Information**
   - Container runtime type
   - Image name and tag
   - Container labels and annotations

3. **Process Mapping**
   - PIDs within the container
   - Process resource usage
   - Process CPU affinity

### Performance Impact

Container discovery has minimal overhead:

- **Collection frequency**: Every 30 seconds (configurable)
- **CPU usage**: <0.1% per container
- **Memory usage**: ~1KB per container node
- **I/O operations**: Read-only from `/sys/fs/cgroup`

## Platform-Specific Machine ID

### Machine ID Discovery

The system implements platform-specific machine ID discovery with proper fallback chains:

#### Linux Systems

<!-- Source: https://github.com/antimetal/system-agent/blob/5445e495c7b69a75a8d67e20ef4ad4294ff1e414/internal/hardware/graph/system_linux.go -->

Machine ID discovery order:

1. `/etc/machine-id` (systemd standard)
2. `/var/lib/dbus/machine-id` (D-Bus fallback)
3. `/sys/class/dmi/id/product_uuid` (hardware UUID, requires root)

```go
// Linux implementation
func getMachineID() string {
    // Try systemd machine-id first
    if id := readFile("/etc/machine-id"); id != "" {
        return id
    }
    
    // Fall back to D-Bus machine-id
    if id := readFile("/var/lib/dbus/machine-id"); id != "" {
        return id
    }
    
    return ""
}
```

#### Non-Linux Systems (Development)

<!-- Source: https://github.com/antimetal/system-agent/blob/5445e495c7b69a75a8d67e20ef4ad4294ff1e414/internal/hardware/graph/system_other.go -->

For development on macOS and other non-Linux systems, the builder generates deterministic IDs:

```go
// Non-Linux mock implementation
func getMachineID() string {
    hostname, _ := os.Hostname()
    h := sha256.Sum256([]byte("machine-id-" + hostname))
    return hex.EncodeToString(h[:16])
}

func getSystemUUID() string {
    hostname, _ := os.Hostname()
    h := sha256.Sum256([]byte("system-uuid-" + hostname))
    
    // Format as UUID
    return fmt.Sprintf("%x-%x-%x-%x-%x",
        h[0:4], h[4:6], h[6:8], h[8:10], h[10:16])
}
```

### Environment Variable Support

The system respects host mount environment variables for containerized deployments:

- `HOST_ETC`: Path to host's `/etc` directory (default: `/etc`)
- `HOST_VAR`: Path to host's `/var` directory (default: `/var`)
- `HOST_SYS`: Path to host's `/sys` directory (default: `/sys`)

Example container deployment:

```yaml
env:
- name: HOST_ETC
  value: /host/etc
- name: HOST_VAR
  value: /host/var
- name: HOST_SYS
  value: /host/sys

volumeMounts:
- name: etc
  mountPath: /host/etc
  readOnly: true
- name: var
  mountPath: /host/var
  readOnly: true
- name: sys
  mountPath: /host/sys
  readOnly: true
```

### Testing Support

The platform-specific approach ensures tests pass on all development platforms:

- **Linux**: Uses real system files
- **macOS**: Generates consistent mock data based on hostname
- **CI/CD**: Works in containerized environments with proper volume mounts

## Performance Considerations

### Collection Overhead

- Hardware discovery reads from `/proc` and `/sys` filesystems
- Typical collection time: <100ms on modern systems
- Update interval configurable (default: 5 minutes)

### Storage Impact

- Each hardware node: ~200-500 bytes
- Typical system: 50-200 nodes total
- Total storage: <100KB per system

## Scalable Storage Architecture for Million-Host Deployments

### The Deduplication Opportunity

At scale, hardware configurations are highly repetitive. Analysis of large fleets shows:

- ~100 unique CPU models across millions of servers
- ~20 common memory configurations (16GB, 32GB, 64GB, 128GB, etc.)
- ~50 unique disk models
- **Result: ~1,000 unique hardware profiles serve 99% of hosts**

### Proposed Approach

Instead of storing complete hardware graphs for each host, we use a **profile catalog pattern**:

1. **Hardware profiles are deduplicated** - Each unique hardware configuration is stored once
2. **Hosts reference profiles** - Each host points to its hardware profile ID
3. **Profile hashing** - Agents compute a hash of their hardware locally for fast deduplication
4. **Differential storage** - Only host-specific data (hostname, serial numbers) stored per-host

### Storage Impact

For 1 million hosts:

- **Without deduplication**: 100KB × 1M = 100GB
- **With profile catalog**:
  - Unique profiles: 1,000 × 100KB = 100MB
  - Host mappings: 1M × 100 bytes = 100MB
  - **Total: 200MB (500x reduction)**

The approach scales with the number of unique hardware configurations, not the number of hosts, making it ideal for large standardized fleets.

### Memory Usage

- Snapshot data held temporarily during collection
- Graph builder processes incrementally
- No persistent memory cache required

## Hardware Manager Configuration

### Direct CollectionConfig Integration

The Hardware Manager now receives CollectionConfig directly from the main initialization, eliminating the Performance Manager layer:

```go
// ManagerConfig provides configuration for the Hardware Manager
type ManagerConfig struct {
    Store            resource.Interface  // Resource store for graph persistence
    CollectionConfig *CollectionConfig   // Direct collection configuration
    UpdateInterval   time.Duration       // Collection interval (default: 5 minutes)
}

// CollectionConfig contains paths and identifiers for collectors
type CollectionConfig struct {
    // File system paths (with container support)
    ProcPath string  // Path to /proc (or HOST_PROC)
    SysPath  string  // Path to /sys (or HOST_SYS)
    EtcPath  string  // Path to /etc (or HOST_ETC)
    DevPath  string  // Path to /dev (or HOST_DEV)
    VarPath  string  // Path to /var (or HOST_VAR)

    // Node identification (from environment package)
    NodeName    string  // From environment.GetNodeName()
    ClusterName string  // From environment.GetClusterName()
}
```

This configuration is initialized in main.go:

```go
// main.go initialization
collectionConfig := &CollectionConfig{
    ProcPath:    environment.GetProcPath(),
    SysPath:     environment.GetSysPath(),
    EtcPath:     environment.GetEtcPath(),
    DevPath:     environment.GetDevPath(),
    VarPath:     environment.GetVarPath(),
    NodeName:    environment.GetNodeName(),
    ClusterName: environment.GetClusterName(),
}

hardwareManager := hardware.NewManager(hardware.ManagerConfig{
    Store:            store,
    CollectionConfig: collectionConfig,
    UpdateInterval:   5 * time.Minute,
})
```

### Leader Election Support

The Hardware Manager implements the `LeaderElectionRunnable` interface but runs on **all nodes**, not just the leader:

<!-- Source: https://github.com/antimetal/system-agent/blob/4531e0efb661baf997b57d2cd9fd977780f86464/internal/hardware/manager.go -->

```go
// NeedLeaderElection returns false to indicate hardware discovery
// should run on all nodes, not just the leader
func (m *Manager) NeedLeaderElection() bool {
    return false
}
```

This ensures:

- Each node discovers its own hardware topology
- No single point of failure for hardware discovery
- Local hardware changes are detected immediately
- Reduced network traffic (no need to broadcast hardware info)
- Direct collector management without intermediate layers

### Direct Collector Creation

The Hardware Manager now creates collectors directly using the CollectionConfig:

```go
func (m *Manager) createCollectors() error {
    // Create CPU info collector
    cpuCollector := collectors.NewCPUInfoCollector(
        m.config.CollectionConfig.ProcPath,
        m.config.CollectionConfig.NodeName,
    )

    // Create memory info collector
    memCollector := collectors.NewMemoryInfoCollector(
        m.config.CollectionConfig.ProcPath,
        m.config.CollectionConfig.NodeName,
    )

    // Create disk info collector
    diskCollector := collectors.NewDiskInfoCollector(
        m.config.CollectionConfig.SysPath,
        m.config.CollectionConfig.NodeName,
    )

    // Create network info collector
    netCollector := collectors.NewNetworkInfoCollector(
        m.config.CollectionConfig.SysPath,
        m.config.CollectionConfig.NodeName,
    )

    // Store collectors for periodic collection
    m.collectors = []Collector{
        cpuCollector,
        memCollector,
        diskCollector,
        netCollector,
    }

    return nil
}
```

This direct approach:

- Eliminates the Performance Manager dependency
- Simplifies the initialization chain
- Provides clear ownership of collector lifecycle
- Reduces complexity in the dependency graph

### Resource Updates

The Hardware Manager now uses `UpdateResource` instead of `AddResource` for better upsert semantics:

<!-- Source: https://github.com/antimetal/system-agent/blob/504496f6100aa5be32168abb57455e46baa8f1ba/internal/hardware/graph/builder.go -->

```go
// UpdateResource performs an upsert - creates if doesn't exist,
// updates if it does
err := store.UpdateResource(ctx, resource)
```

Benefits:

- Eliminates "resource already exists" errors
- Simplifies retry logic
- Handles node restarts gracefully
- Reduces error log noise

### Container Environment Support

When running in containers, the Hardware Manager uses environment-aware paths:

```yaml
# Kubernetes deployment example
apiVersion: apps/v1
kind: Deployment
metadata:
  name: system-agent
spec:
  template:
    spec:
      containers:
      - name: agent
        env:
        - name: NODE_NAME
          valueFrom:
            fieldRef:
              fieldPath: spec.nodeName
        - name: CLUSTER_NAME
          value: "production-cluster"
        - name: HOST_PROC
          value: "/host/proc"
        - name: HOST_SYS
          value: "/host/sys"
        - name: HOST_ETC
          value: "/host/etc"
        - name: HOST_VAR
          value: "/host/var"
        - name: HOST_DEV
          value: "/host/dev"
        volumeMounts:
        - name: proc
          mountPath: /host/proc
          readOnly: true
        - name: sys
          mountPath: /host/sys
          readOnly: true
        - name: etc
          mountPath: /host/etc
          readOnly: true
        - name: var
          mountPath: /host/var
          readOnly: true
        - name: dev
          mountPath: /host/dev
          readOnly: true
      volumes:
      - name: proc
        hostPath:
          path: /proc
      - name: sys
        hostPath:
          path: /sys
      - name: etc
        hostPath:
          path: /etc
      - name: var
        hostPath:
          path: /var
      - name: dev
        hostPath:
          path: /dev
```

The Hardware Manager automatically uses these paths through the CollectionConfig, ensuring proper hardware discovery in containerized environments.

### Testing Infrastructure

#### Benchmark Tests

New benchmark tests measure container manager performance:

<!-- Source: https://github.com/antimetal/system-agent/blob/abc6d12a45ac9c98a27a5a4e98ea8f6caa658806/internal/containers/manager_bench_test.go -->

```go
// BenchmarkContainerDiscovery measures discovery performance
// Results: ~1ms per container with 1000 containers
func BenchmarkContainerDiscovery(b *testing.B) {
    // Benchmark with various container counts
    for _, count := range []int{10, 100, 1000} {
        b.Run(fmt.Sprintf("containers-%d", count), func(b *testing.B) {
            // Discovery performance testing
        })
    }
}
```

Performance results:

- 10 containers: ~100μs
- 100 containers: ~1ms  
- 1000 containers: ~10ms

#### KIND Cluster Testing

Enhanced testing with KIND (Kubernetes in Docker) clusters:

<!-- Source: https://github.com/antimetal/system-agent/blob/abc6d12a45ac9c98a27a5a4e98ea8f6caa658806/config/kind-topology-cluster.yaml -->

```yaml
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
- role: control-plane
- role: worker
  extraMounts:
  - hostPath: /sys
    containerPath: /host/sys
    readOnly: true
- role: worker
  extraMounts:
  - hostPath: /sys
    containerPath: /host/sys
    readOnly: true
```

Test workloads include:

- CPU-pinned workloads for affinity testing
- Init container workloads for lifecycle testing
- Multi-container pods for relationship testing

## Future Enhancements

### Cross-Linking with Runtime and Kubernetes

Link hardware nodes to runtime and Kubernetes nodes:

```
K8s Node → [RunsOn] → SystemNode
K8s Pod → [ScheduledOn] → CPUCoreNode
ContainerNode → [RunsOn] → CPUCoreNode (via cpuset.cpus)
ContainerNode → [AllocatedTo] → NUMANode (via cpuset.mems)
```

See [Runtime Discovery](Runtime-Discovery) for complete container and process topology integration.

### Extended Hardware Support

- GPU devices and topology
- InfiniBand/RDMA adapters
- Hardware accelerators (TPU, FPGA)
- Power management states
- Thermal sensors

### Performance Metrics Integration

- Attach real-time metrics to hardware nodes
- CPU utilization per core
- Memory bandwidth per NUMA node
- Disk I/O per device
- Network throughput per interface

### Advanced Relationships

- PCIe bus topology
- Memory channel configuration
- CPU cache hierarchy
- Interrupt affinity

## References

- [Linux /proc filesystem](https://www.kernel.org/doc/html/latest/filesystems/proc.html)
- [Linux /sys filesystem](https://www.kernel.org/doc/html/latest/admin-guide/sysfs-rules.html)
- [NUMA Architecture](https://www.kernel.org/doc/html/latest/vm/numa.html)
- [RDF Triplets](https://www.w3.org/TR/rdf-concepts/)
- [Protocol Buffers](https://developers.google.com/protocol-buffers)

---

*This document was migrated from the repository docs. Last updated: 2025-01-19*
