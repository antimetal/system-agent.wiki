# Architecture Overview

The Antimetal System Agent is built with a modular, event-driven architecture designed for reliability, performance, and extensibility. The agent supports both Kubernetes and standalone (non-Kubernetes) deployment modes.

## Core Design Principles

1. **Event-Driven Architecture** - Components communicate through events and channels
2. **Separation of Concerns** - Each component has a single, well-defined responsibility
3. **Cloud-Agnostic Design** - Abstractions allow for multiple cloud providers
4. **Fault Tolerance** - Automatic recovery and retry mechanisms throughout
5. **Performance First** - Efficient batching, caching, and concurrent processing
6. **Flexible Deployment** - Runs in Kubernetes clusters or standalone on bare metal/VMs

## High-Level Architecture

```mermaid
graph TB
    Platform["Antimetal Platform<br/>(Intake Service)"]
    OTelCollector["OpenTelemetry<br/>Collector"]
    ObservabilityBackends["Observability<br/>Backends"]

    subgraph SystemAgent ["System Agent"]
        subgraph MainController ["Main Controller"]
            K8sController["K8s<br/>Controller"]
            IntakeWorker["Intake<br/>Worker"]
            ConfigManager["Configuration<br/>Manager<br/>(internal/config)"]
            PerfManager["Performance<br/>Manager<br/>(internal/perf/manager)"]
            HardwareManager["Hardware<br/>Manager<br/>(internal/hardware)"]
            ContainerManager["Container<br/>Manager<br/>(internal/containers)"]
            MetricsRouter["Metrics<br/>Router"]

            subgraph ResourceStore ["Resource Store (BadgerDB)<br/>(internal/resource/store)"]
                Resources["Resources"]
                Relationships["Relationships"]
                EventRouter["Event Router"]
            end
        end

        subgraph CloudProvider ["Cloud Provider Abstraction"]
            EKS["EKS"]
            GKE["GKE"]
            AKS["AKS"]
            KIND["KIND"]
        end
    end

    K8sAPI["Kubernetes<br/>API Server"]
    LinuxKernel["Linux Kernel<br/>/proc, /sys, eBPF"]
    ContainerRuntimes["Container<br/>Runtimes"]


    IntakeWorker -.->|gRPC Stream| Platform
    K8sController --> ResourceStore
    ResourceStore --> IntakeWorker
    ConfigManager --> PerfManager
    PerfManager --> MetricsRouter
    HardwareManager --> ResourceStore
    ContainerManager --> HardwareManager
    MetricsRouter -.->|OTLP gRPC| OTelCollector
    OTelCollector --> ObservabilityBackends

    SystemAgent --> K8sAPI
    SystemAgent --> LinuxKernel
    ContainerManager --> ContainerRuntimes
```

## Deployment Modes

The System Agent supports two deployment modes controlled by the `--enable-kubernetes-controller` flag:

### Kubernetes Mode (Default)
- **Enabled**: K8s controller, K8s intake worker, leader election
- **Use Case**: Monitoring Kubernetes clusters
- **Components**: Full component set including Kubernetes integration

### Standalone Mode
- **Enabled**: Hardware manager, container manager, performance collectors
- **Disabled**: K8s controller, K8s intake worker, leader election
- **Use Case**: Bare metal servers, VMs, edge devices
- **Components**: System monitoring without Kubernetes dependencies

For detailed information, see [Deployment Modes](Deployment-Modes).

## Component Overview

### 1. Main Controller (`cmd/main.go`)

The orchestrator that initializes and manages all components:

- Parses configuration and command-line flags
- Sets up the controller-runtime manager (Kubernetes mode only)
- Initializes the resource store and all managers
- Starts all subsystems based on deployment mode
- Manages graceful shutdown

### 2. Kubernetes Controller (`internal/kubernetes/agent`)

*Active only in Kubernetes mode (`--enable-kubernetes-controller=true`)*

Monitors Kubernetes resources using the controller-runtime framework:

- **Watches**: Nodes, Pods, Services, Deployments, StatefulSets, DaemonSets, ReplicaSets, PVs, PVCs, Jobs
- **Features**: Leader election, concurrent reconciliation, index-based lookups
- **Output**: Normalized resources sent to the Resource Store

### 3. Resource Store (`internal/resource/store`)

Central data hub built on BadgerDB:

- **Storage**: In-memory key-value store for fast access
- **Resources**: Generic cloud/Kubernetes resources with metadata
- **Relationships**: RDF triplets (subject-predicate-object)
- **Events**: Publishes Add/Update/Delete events to subscribers
- **Location**: Moved from `pkg/resource` to `internal/resource` for better encapsulation

### 4. Intake Worker (`internal/intake`)

Streams data to the Antimetal platform:

- **Protocol**: gRPC with protobuf messages
- **Batching**: Configurable batch size and time windows
- **Reliability**: Exponential backoff, automatic reconnection
- **Features**: Heartbeat mechanism, stream health monitoring

### 5. Configuration Manager (`internal/config`)

Manages dynamic configuration and collector lifecycle:

- **Architecture**: Centralized configuration distribution
- **Features**: AMS config integration, file-based config, dynamic updates
- **Integration**: Works with Performance Manager for collector configuration
- **Patterns**: Subscription-based updates, type-safe configuration

### 6. Performance Manager (`internal/perf/manager`)

Collects system and hardware metrics:

- **Architecture**: Pluggable collector system coordinated by Configuration Manager
- **Data Sources**: `/proc`, `/sys`, eBPF programs
- **Collectors**: CPU, Memory, Network, Disk, NUMA, and more
- **Patterns**: PointCollector (one-shot) and ContinuousCollector (streaming)
- **Location**: Moved from `pkg/performance` to `internal/perf/manager`

### 7. Hardware Manager (`internal/hardware`)

Manages hardware topology and resource discovery:

- **Architecture**: Graph-based hardware relationships
- **Features**: Node topology, CPU/Memory/Disk discovery, container mapping
- **Integration**: Works with Container Manager for runtime discovery
- **Patterns**: Snapshot-based state management

### 8. Container Manager (`internal/containers`)

Discovery and monitoring of container processes:

- **Architecture**: Runtime-agnostic container discovery
- **Features**: Process-to-container mapping, cgroup parsing, runtime detection
- **Integration**: Provides container context to Hardware Manager
- **Patterns**: Multi-runtime support (Docker, containerd, CRI-O, Podman)

### 9. Cloud Provider Abstraction

Provides cloud-specific functionality:

- **Interface**: Simple provider contract (Name, ClusterName, Region)
- **Implementations**: EKS (full), KIND (local), GKE/AKS (planned)
- **Discovery**: Auto-detects cloud environment

## Data Flow Patterns

### Resource Collection Flow

```mermaid
graph LR
    K8sAPI["K8s API Server"] --> Informers --> Controller --> Reconcile --> ResourceStore["Resource Store<br/>(internal/resource/store)"] --> Event
```

### Event Processing Flow

```mermaid
graph LR
    ResourceChange["Resource Change"] --> StoreTransaction["Store Transaction"] --> EventGeneration["Event Generation"] --> TypeFiltering["Type Filtering"] --> Subscribers
```

### Intake Upload Flow

```mermaid
graph LR
    Event --> IntakeWorker["Intake Worker<br/>(internal/intake)"] --> BatchQueue["Batch Queue"] --> gRPCStream["gRPC Stream"] --> AntimetalPlatform["Antimetal Platform"]
```

### Performance Collection Flow

```mermaid
graph LR
    Kernel["Kernel (/proc, /sys)"] --> Collector --> PerformanceManager["Performance Manager"] --> MetricsRouter["Metrics Router"]
    ConfigManager["Configuration Manager"] --> PerformanceManager
```

### Metrics Pipeline Flow

```mermaid
graph LR
    Config["Config Manager"] --> PerfManager["Performance Manager<br/>(internal/perf/manager)"] --> EventBus["Event Bus"] --> MetricsRouter["Metrics Router"] --> OTelConsumer["OpenTelemetry Consumer"] --> OTelCollector["OTel Collector"] --> Backends["Observability Backends"]
```

### Container Discovery Flow

```mermaid
sequenceDiagram
    participant R as Container Runtime
    participant CM as Container Manager
    participant D as Discovery
    participant PM as Performance Manager
    participant GB as Graph Builder
    participant RS as Resource Store

    CM->>D: Discover containers
    D->>R: Parse cgroups
    R-->>D: Container info
    CM->>PM: Get process stats
    PM-->>CM: Process data
    CM->>GB: Build runtime graph
    GB->>RS: Store resources
    GB->>RS: Create relationships
    Note over RS: Container→Process→CPU/Memory relationships
```

### Runtime Topology Graph

```mermaid
graph TB
    subgraph Node["Physical Node"]
        CPU0["CPU 0"]
        CPU1["CPU 1"]
        MEM["Memory"]
    end

    subgraph Container1["Container A<br/>(Docker)"]
        P1["Process 1234<br/>(nginx)"]
        P2["Process 1235<br/>(worker)"]
    end

    subgraph Container2["Container B<br/>(containerd)"]
        P3["Process 2001<br/>(app)"]
    end

    Node -->|hosts| Container1
    Node -->|hosts| Container2
    Container1 -->|runs| P1
    Container1 -->|runs| P2
    Container2 -->|runs| P3
    P1 -->|affinity| CPU0
    P2 -->|affinity| CPU0
    P3 -->|affinity| CPU1
    Container1 -->|limits| MEM
    Container2 -->|limits| MEM
```

## Metrics Pipeline Architecture

### 10. Metrics Pipeline

Exports performance and system metrics using OpenTelemetry standards:

- **Event Bus**: Buffered event distribution with backpressure handling
- **Metrics Router**: Central orchestrator for consumer management and event routing
- **OpenTelemetry Consumer**: OTLP gRPC export with semantic conventions
- **Integration**: Kubernetes controller-runtime lifecycle management

**Key Features:**

- OTLP gRPC protocol support with compression and TLS
- OpenTelemetry semantic conventions for system metrics
- Configurable retry logic and exponential backoff
- Health monitoring and graceful degradation

For detailed information, see [Metrics Pipeline Architecture](Metrics-Pipeline-Architecture).

## Key Design Patterns

### 1. Event-Driven Communication

- Components are loosely coupled through events
- Resource Store acts as an event bus
- Subscribers filter events by resource type
- Non-blocking channel operations

### 2. Interface-Based Abstractions

```go
// Cloud Provider
type Provider interface {
    Name() string
    ClusterName(ctx context.Context) (string, error)
    Region(ctx context.Context) (string, error)
}

// Collector
type Collector interface {
    Name() string
    Collect(ctx context.Context) (any, error)
}
```

### 3. Graceful Degradation

- Missing optional data doesn't cause failures
- Collectors handle missing files gracefully
- Network failures trigger exponential backoff
- Partial data is better than no data

### 4. Resource-Efficient Design

- Batching reduces network overhead
- In-memory caching minimizes I/O
- Concurrent processing maximizes throughput
- Careful memory management prevents leaks

## Concurrency Model

### Goroutine Organization

- **Main**: Orchestration and lifecycle management
- **Controller Workers**: Parallel Kubernetes reconciliation
- **Intake Worker**: Dedicated gRPC streaming
- **Collectors**: Independent metric collection
- **Event Router**: Fan-out event distribution

### Synchronization

- **Channels**: Primary communication mechanism
- **Mutexes**: Protecting shared state (sparingly used)
- **Context**: Propagating cancellation and deadlines
- **WaitGroups**: Coordinating shutdown

## Extension Points

### 1. Adding New Collectors

Implement the Collector interface and register:

```go
func init() {
    performance.Register(MetricTypeCustom, NewCustomCollector)
}
```

### 2. Adding Cloud Providers

Implement the Provider interface:

```go
type CustomProvider struct{}
func (p *CustomProvider) Name() string { return "custom" }
func (p *CustomProvider) ClusterName(ctx context.Context) (string, error) { ... }
func (p *CustomProvider) Region(ctx context.Context) (string, error) { ... }
```

### 3. Custom Resource Types

Define new protobuf messages and register handlers.

## Performance Characteristics

- **Startup Time**: < 10 seconds typical
- **Memory Usage**: 100-500MB depending on cluster size
- **CPU Usage**: < 100m typical, spikes during reconciliation
- **Network**: Batched uploads reduce bandwidth
- **Storage**: In-memory with optional persistence

## Security Architecture

- **Container**: Runs as non-root user (65532)
- **Base Image**: Distroless for minimal attack surface
- **Network**: TLS for all external connections
- **Auth**: API key-based authentication
- **RBAC**: Minimal Kubernetes permissions

## High Availability

- **Leader Election**: Single active instance per cluster
- **State Recovery**: Rebuilds from Kubernetes API
- **Graceful Handoff**: Clean leader transitions
- **Health Checks**: Liveness and readiness probes

---

Next: [Component Diagram](Component-Diagram) | [Data Flow](Data-Flow)
