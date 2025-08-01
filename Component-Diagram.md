# Component Diagram

This page provides visual representations of the Antimetal System Agent architecture, showing how components interact and data flows through the system.

## High-Level System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Antimetal Platform                       │
│                         (Intake Service)                        │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ^ gRPC Stream
                                │
┌───────────────────────────────┴─────────────────────────────────┐
│                           System Agent                          │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                     Main Controller                      │   │
│  │                                                          │   │
│  │  ┌─────────────┐  ┌──────────────┐  ┌────────────────┐ │   │
│  │  │     K8s     │  │   Intake     │  │  Performance   │ │   │
│  │  │ Controller  │  │   Worker     │  │    Manager     │ │   │
│  │  └──────┬──────┘  └──────┬───────┘  └───────┬────────┘ │   │
│  │         │                │                   │           │   │
│  │         │                │                   │           │   │
│  │         v                v                   v           │   │
│  │  ┌─────────────────────────────────────────────────────┐ │   │
│  │  │           Resource Store (BadgerDB)                 │ │   │
│  │  │                                                     │ │   │
│  │  │  Resources  │  Relationships  │  Event Router      │ │   │
│  │  └─────────────────────────────────────────────────────┘ │   │
│  │                                                          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │             Cloud Provider Abstraction                  │   │
│  │                                                          │   │
│  │  ┌────────┐  ┌────────┐  ┌────────┐  ┌───────────────┐ │   │
│  │  │  EKS   │  │  GKE   │  │  AKS   │  │     KIND      │ │   │
│  │  └────────┘  └────────┘  └────────┘  └───────────────┘ │   │
│  │                                                          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
                    │                                │
                    v                                v
         ┌──────────────────┐            ┌───────────────────┐
         │   Kubernetes     │            │   Linux Kernel    │
         │   API Server     │            │ /proc, /sys, eBPF │
         └──────────────────┘            └───────────────────┘
```

## Component Interaction Flow

### 1. Kubernetes Resource Collection

```
┌─────────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│ Kubernetes  │───>│   Informers  │───>│ Controller  │───>│   Resource   │
│ API Server  │    │  (Watchers)  │    │ Reconcilers │    │    Store     │
└─────────────┘    └──────────────┘    └─────────────┘    └──────────────┘
       │                   │                   │                   │
       v                   v                   v                   v
┌─────────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│ Pods, Nodes │    │ Deployments  │    │   Events    │    │   Stored     │
│  Services   │    │ StatefulSets │    │  Published  │    │   Objects    │
│ ConfigMaps  │    │  DaemonSets  │    │             │    │              │
└─────────────┘    └──────────────┘    └─────────────┘    └──────────────┘
```

### 2. Performance Metrics Collection

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│    Linux    │───>│ Collectors  │───>│ Performance │───>│   Metrics   │
│   Kernel    │    │ (14 types)  │    │   Manager   │    │    Store    │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
       │                   │                   │                   │
       v                   v                   v                   v
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│ /proc/stat  │    │ CPU, Memory │    │ Continuous  │    │   Batched   │
│/proc/meminfo│    │   Network   │    │  & Point    │    │  Upload to  │
│ /sys/block  │    │ Disk, NUMA  │    │ Collectors  │    │  Platform   │
│ eBPF progs  │    │  Execsnoop  │    │             │    │             │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
```

### 3. Data Upload Pipeline

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  Resource   │───>│    Event    │───>│   Intake    │───>│  Antimetal  │
│    Store    │    │   Router    │    │   Worker    │    │  Platform   │
│   Events    │    │             │    │             │    │             │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
       │                   │                   │                   │
       v                   v                   v                   v
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│ Add/Update/ │    │    Type     │    │ Batch Queue │    │ gRPC Stream │
│   Delete    │    │  Filtering  │    │ (time/size) │    │    with     │
│ Operations  │    │ Subscribers │    │ Retry Logic │    │   Backoff   │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
```

## Component Details

### Core Components

#### Main Controller

- **Role**: Orchestrator and lifecycle manager  
- **Responsibilities**:
  - Parse configuration and CLI flags
  - Initialize all subsystems
  - Handle graceful shutdown
  - Coordinate between components

#### Kubernetes Controller

- **Role**: K8s resource monitoring
- **Pattern**: Controller Runtime framework
- **Features**: Leader election, concurrent reconciliation
- **Watches**: Nodes, Pods, Services, Deployments, StatefulSets, DaemonSets, ReplicaSets, PVs, PVCs, Jobs

#### Resource Store

- **Role**: Central data hub
- **Technology**: BadgerDB (in-memory key-value)
- **Components**:
  - **Resources**: Normalized K8s/cloud objects
  - **Relationships**: RDF triplets for object relations
  - **Event Router**: Pub/sub for component communication

#### Intake Worker  

- **Role**: Data streaming to platform
- **Protocol**: gRPC with protobuf
- **Features**: Batching, exponential backoff, health monitoring

#### Performance Manager

- **Role**: System metrics collection
- **Architecture**: Pluggable collector system
- **Patterns**: PointCollector (one-shot) and ContinuousCollector (streaming)

#### Cloud Provider Abstraction

- **Role**: Multi-cloud metadata discovery
- **Interface**: Name(), ClusterName(), Region()
- **Implementations**: EKS (full), KIND (local), GKE/AKS (planned)

### Performance Collectors

#### System Metrics Collectors

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│     CPU      │  │    Memory    │  │   Network    │  │     Disk     │
│ /proc/stat   │  │/proc/meminfo │  │/proc/net/dev │  │/proc/diskstat│
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘

┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│     Load     │  │     TCP      │  │   Process    │
│/proc/loadavg │  │/proc/net/tcp │  │ /proc/[pid]  │
└──────────────┘  └──────────────┘  └──────────────┘
```

#### Hardware Info Collectors  

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│   CPU Info   │  │ Memory Info  │  │  Disk Info   │  │ Network Info │
│/proc/cpuinfo │  │/proc/meminfo │  │ /sys/block   │  │/sys/class/net│
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘

┌──────────────┐
│     NUMA     │
│ /sys/devices │
│ /system/node │
└──────────────┘
```

#### Advanced Collectors

```
┌──────────────┐  ┌──────────────┐
│  Execsnoop   │  │    Kernel    │
│     eBPF     │  │  /dev/kmsg   │
│   Program    │  │              │
└──────────────┘  └──────────────┘
```

## Concurrency Model

### Goroutine Organization

```
                        ┌──────────────┐
                        │     Main     │ <── Orchestration & lifecycle
                        └──────┬───────┘
                               │
            ┌──────────────────┼──────────────────┬─────────────────┐
            │                  │                  │                 │
            v                  v                  v                 v
    ┌──────────────┐   ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
    │  Controller  │   │    Intake    │  │  Collectors  │  │    Event     │
    │   Workers    │   │    Worker    │  │ (14 types)   │  │    Router    │
    └──────────────┘   └──────────────┘  └──────────────┘  └──────────────┘
         ^                     ^                  ^                  ^
         │                     │                  │                  │
    Parallel K8s         Dedicated gRPC    Independent        Fan-out event
    reconciliation         streaming      metric collection    distribution
```

### Communication Patterns

- **Channels**: Primary inter-component communication
- **Mutexes**: Minimal shared state protection
- **Context**: Cancellation and deadline propagation  
- **WaitGroups**: Coordinated shutdown

## Extension Points

### Adding New Collectors

```go
func init() {
    performance.Register(MetricTypeCustom, NewCustomCollector)
}
```

### Adding Cloud Providers

```go
type CustomProvider struct{}
func (p *CustomProvider) Name() string { return "custom" }
func (p *CustomProvider) ClusterName(ctx context.Context) (string, error) { ... }
func (p *CustomProvider) Region(ctx context.Context) (string, error) { ... }
```

## Deployment Architecture

### Container Structure

```
┌─────────────────────────────────────────────────────────────────┐
│                       Kubernetes Cluster                        │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                antimetal-system namespace                 │  │
│  │                                                           │  │
│  │  ┌─────────────────────────────────────────────────────┐  │  │
│  │  │                  system-agent pod                   │  │  │
│  │  │                                                     │  │  │
│  │  │  ┌─────────────────────────────────────────────┐  │  │  │ │
│  │  │  │                 Container                   │  │  │  │ │
│  │  │  │  • Distroless base image                    │  │  │  │ │
│  │  │  │  • Non-root user (65532)                    │  │  │  │ │
│  │  │  │  • TLS for external connections             │  │  │  │ │
│  │  │  │  • Volume mounts:                           │  │  │  │ │
│  │  │  │    /host/proc --> /proc                     │  │  │  │ │
│  │  │  │    /host/sys  --> /sys                      │  │  │  │ │
│  │  │  └─────────────────────────────────────────────┘  │  │  │ │
│  │  └─────────────────────────────────────────────────────┘  │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### RBAC Permissions

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ ClusterRole  │───>│ ServiceAccnt │───>│    System    │
│ • get pods   │    │  antimetal-  │    │    Agent     │
│ • list nodes │    │    agent     │    │   Process    │
│ • watch svc  │    │              │    │              │
└──────────────┘    └──────────────┘    └──────────────┘
```

## Next Steps

- [Architecture Overview](Architecture-Overview) - Detailed component descriptions
- [Data Flow](Data-Flow) - How data moves through the system  
- [Performance Monitoring](Performance-Monitoring) - Collector system details
- [Kubernetes Controller](Kubernetes-Controller) - Resource monitoring specifics

---

*This diagram reflects the system architecture as documented. For the latest implementation details, see the [source code](https://github.com/antimetal/system-agent).*
