# Data Flow

This document describes how data moves through the Antimetal System Agent, from collection sources to the Antimetal platform. Understanding these flows is essential for troubleshooting, performance optimization, and extending the system.

## Overview

The System Agent processes two primary types of data:

1. **Kubernetes Resources** - Objects from the K8s API (pods, nodes, services, etc.)
2. **Performance Metrics** - System metrics from Linux kernel interfaces

The system uses a **simplified, direct-publish architecture** where:

- Kubernetes resources flow through the Resource Store
- Performance metrics are published directly to a metrics bus by collectors
- Both streams converge at the Intake Worker for transmission to the Antimetal platform

## Simplified Architecture

The System Agent architecture has been optimized to reduce complexity and latency:

### Key Components

1. **Environment Package** - Central configuration provider
   - Supplies NodeName, ClusterName, and filesystem paths
   - Provides consistent configuration to all components

2. **Hardware Manager** - Collector lifecycle management
   - Receives CollectionConfig from Environment Package
   - Creates and manages collector instances
   - Handles collector failures and restarts

3. **Metrics Bus** - Direct event channel system
   - Collectors publish metrics directly (no aggregation layer)
   - Unbuffered channels for real-time delivery
   - Multiple consumers can subscribe to events

4. **Intake Worker** - Unified data consumer
   - Consumes from both Resource Store (K8s) and Metrics Bus (performance)
   - Converts to protobuf and handles batching
   - Manages gRPC streaming to platform

### Benefits of Direct Publishing

- **Lower Latency**: No intermediate processing or batching at collection layer
- **Reduced Memory**: No aggregation buffers or transformation caches
- **Simpler Debugging**: Direct path from source to consumer
- **Better Scalability**: Independent collector scaling without bottlenecks

## Primary Data Flows

### 1. Kubernetes Resource Collection Flow

```mermaid
flowchart LR
    K8S["Kubernetes<br/>API Server<br/><br/>REST API<br/>HTTP/JSON<br/>Resources"] --> INF["Informers<br/>(Watchers)<br/><br/>Add/Update/<br/>Delete<br/>Events"]
    INF --> CTRL["Controller<br/>Reconcile<br/><br/>Normalize<br/>Transform<br/>Enrich"]
    CTRL --> STORE["Resource<br/>Store<br/><br/>Store<br/>BadgerDB<br/>Transaction"]
```

**Detailed Steps:**

1. **Kubernetes API** - System agent watches K8s resources using informers
2. **Informers** - Cache and detect changes, emit Add/Update/Delete events  
3. **Controller Reconcile** - Process events, normalize data, add metadata
4. **Resource Store** - Persist to BadgerDB, emit internal events for subscribers

### 2. Performance Metrics Collection Flow

```mermaid
flowchart LR
    ENV["Environment<br/>Package<br/><br/>NodeName<br/>ClusterName<br/>Mount Paths"] --> HW["Hardware<br/>Manager<br/><br/>Creates &<br/>Manages<br/>Collectors"]
    KERNEL["Linux<br/>Kernel<br/><br/>/proc/stat<br/>/proc/meminfo<br/>/sys/block<br/>eBPF progs"] --> COLL["Collectors<br/>(14 types)<br/><br/>Parse &<br/>Structure<br/>Data"]
    HW --> COLL
    COLL --> BUS["Metrics<br/>Bus<br/><br/>Event<br/>Channel<br/>System"]
    BUS --> CONS["Consumers<br/><br/>Intake Worker<br/>& Others"]
```

**Detailed Steps:**

1. **Environment Package** - Provides configuration: NodeName, ClusterName, filesystem paths
2. **Hardware Manager** - Receives CollectionConfig, creates and manages collectors
3. **Linux Kernel** - Data sources: /proc, /sys filesystems, eBPF programs
4. **Collectors** - 14 different collectors parse and structure the raw data
5. **Metrics Bus** - Collectors publish metrics directly to event channel
6. **Consumers** - Intake Worker and other consumers read from metrics bus

### 3. Event Processing and Routing Flow

```mermaid
flowchart LR
    STORE["Resource<br/>Store<br/><br/>Add/Update/<br/>Delete<br/>Operations"] --> EVENT["Event<br/>Generation<br/><br/>Event with<br/>Resource<br/>Metadata"]
    BUS["Metrics<br/>Bus<br/><br/>Performance<br/>Events"] --> EVENT
    EVENT --> FILTER["Type<br/>Filtering<br/><br/>Route to<br/>Interested<br/>Subscribers"]
    FILTER --> SUB["Subscriber<br/>Components<br/><br/>Intake<br/>Worker<br/>(Primary)"]
```

**Detailed Steps:**

1. **Resource Store Transaction** - Any change to stored data triggers event
2. **Metrics Bus** - Performance collectors publish metrics directly as events
3. **Event Generation** - Creates event with operation type and resource/metric data
4. **Type Filtering** - Routes events to subscribers based on resource/metric type
5. **Subscribers** - Intake Worker receives events for upstream transmission

### 4. Upstream Data Transmission Flow

```mermaid
flowchart LR
    K8S["K8s<br/>Events<br/><br/>Resource<br/>Changes"] --> INTAKE["Intake<br/>Worker<br/><br/>Convert to<br/>Protobuf<br/>Messages"]
    METRICS["Metrics<br/>Bus<br/><br/>Performance<br/>Events"] --> INTAKE
    INTAKE --> BATCH["Batch<br/>Queue<br/><br/>Size/Time<br/>Based<br/>Batching"]
    BATCH --> PLATFORM["Antimetal<br/>Platform<br/><br/>gRPC Stream<br/>with TLS<br/>& Auth"]
```

**Detailed Steps:**

1. **K8s Events** - Resource changes from the Resource Store
2. **Metrics Bus** - Performance events directly from collectors
3. **Intake Worker** - Converts both event types to protobuf messages for transmission
4. **Batch Queue** - Accumulates messages based on size/time thresholds
5. **Antimetal Platform** - Receives data via secure gRPC stream

## Data Types and Transformations

### Kubernetes Resource Data

**Input Format (from K8s API):**

```json
{
  "apiVersion": "v1",
  "kind": "Pod",
  "metadata": {
    "name": "example-pod",
    "namespace": "default",
    "labels": {...},
    "annotations": {...}
  },
  "spec": {...},
  "status": {...}
}
```

**Normalized Format (in Resource Store):**

```go
type Resource struct {
    ID          string
    Type        string
    Name        string
    Namespace   string
    Cluster     string
    Region      string
    Provider    string
    Metadata    map[string]string
    Spec        interface{}
    Status      interface{}
    Timestamp   time.Time
}
```

### Performance Metrics Data

**Input Format (from /proc/stat):**

```
cpu  1234 56 789 10000 200 30 40 50 60 70
cpu0 600 30 400 5000 100 15 20 25 30 35
```

**Structured Format (from CPU Collector):**

```go
type CPUStats struct {
    CPUIndex    int32
    User        uint64
    Nice        uint64
    System      uint64
    Idle        uint64
    IOWait      uint64
    IRQ         uint64
    SoftIRQ     uint64
    Steal       uint64
    Guest       uint64
    GuestNice   uint64
}
```

## Error Handling and Retry Logic

### Collection Failures

- **Informer Disconnection**: Automatic reconnection with exponential backoff
- **Missing Proc Files**: Graceful degradation, log warnings, continue collection
- **Collector Errors**: Individual collector failures don't affect others
- **Hardware Manager**: Handles collector lifecycle, restarts failed collectors
- **Metrics Bus**: Non-blocking sends prevent collector stalls

### Transmission Failures  

- **Network Issues**: Exponential backoff with jitter
- **gRPC Stream Errors**: Automatic stream recreation
- **Batch Failures**: Retry individual messages, dead letter queue for persistent failures

## Performance Considerations

### Direct Publishing Benefits

- **Reduced Latency**: Collectors publish directly to metrics bus without intermediary
- **Lower Memory Usage**: No aggregation layer means less buffering
- **Simplified Flow**: Direct path from collectors to consumers

### Batching Strategy

- **Size Threshold**: 1MB default batch size
- **Time Threshold**: 30 second maximum batch age
- **Adaptive**: Adjusts based on event rate and network conditions

### Memory Management

- **Event Channels**: Bounded channels with back-pressure
- **Batch Buffers**: Pre-allocated pools to reduce GC pressure
- **Resource Store**: LRU eviction for old data
- **Metrics Bus**: Unbuffered channels for real-time delivery

### Throughput Optimization

- **Concurrent Processing**: Parallel collector execution
- **Direct Publishing**: No serialization between collectors and bus
- **Pipeline Parallelism**: Overlapping collection and transmission
- **Compression**: gRPC message compression reduces bandwidth

## Architecture Evolution

> **Note**: Prior to v2.0.0, the System Agent used a Performance Manager component that aggregated and batched metrics before publishing. This layer was removed in favor of direct publishing from collectors to the metrics bus, resulting in lower latency and reduced memory usage.

## Monitoring Data Flow

### Key Metrics

- `events_generated_total{type, operation}` - Events created by type
- `batch_queue_size` - Current items waiting for transmission
- `upload_duration_seconds` - Time to transmit batches
- `collector_errors_total{collector}` - Collection failure rates
- `metrics_bus_published_total{collector}` - Metrics published per collector
- `metrics_bus_consumed_total{consumer}` - Metrics consumed per consumer

### Troubleshooting

- **Slow Collection**: Check collector-specific metrics and /proc filesystem access
- **Event Backlog**: Monitor batch queue size and upstream connectivity
- **Missing Data**: Verify informer health and RBAC permissions
- **Metrics Bus Issues**: Check channel capacity and consumer processing rates
- **Collector Failures**: Review Hardware Manager logs for restart attempts

## Next Steps

- [Component Diagram](Component-Diagram) - Visual system architecture
- [Architecture Overview](Architecture-Overview) - Detailed component descriptions  
- [Performance Monitoring](Performance-Monitoring) - Collector system details
- [Troubleshooting](Troubleshooting) - Common data flow issues

---

*This document describes the data flow patterns as implemented. For configuration options, see [Configuration Guide](Configuration-Guide).*
