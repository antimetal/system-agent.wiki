# Metrics Pipeline Architecture

## Overview

The system-agent implements a streamlined metrics pipeline that exports performance and system data using OpenTelemetry standards via OTLP gRPC protocol. The architecture follows a direct collector-to-consumer pattern that eliminates unnecessary layers while providing high performance and reliability.

## Simplified Architecture

### Core Design Principles

1. **Direct Publishing**: Performance collectors publish events directly to the metrics bus
2. **Consumer-Owned Tagging**: Each consumer manages its own backend-specific tags and metadata
3. **Independent Collectors**: Collectors run at their own intervals without forced synchronization
4. **Clean Separation**: Bus handles routing, consumers handle formatting and export

```mermaid
graph TD
    A[CPU Collector] --> D[Metrics Bus]
    B[Memory Collector] --> D
    C[Disk Collector] --> D
    E[Network Collector] --> D
    F[Process Collector] --> D
    
    D --> G[OpenTelemetry Consumer]
    D --> H[Debug Consumer]
    D --> I[Prometheus Consumer]
    
    G --> J[OTLP gRPC Exporter]
    H --> K[Debug Logger]
    I --> L[Prometheus Remote Write]
    
    J --> M[OpenTelemetry Collector]
    L --> N[Prometheus Server]
    M --> O[Observability Backends]
    
    subgraph "Collection Layer"
        A
        B
        C
        E
        F
    end
    
    subgraph "Routing Layer"
        D
    end
    
    subgraph "Export Layer"
        G
        H
        I
        J
        K
        L
    end
    
    subgraph "External"
        M
        N
        O
    end
```

## Architecture Components

### 1. Performance Collectors

**Direct Publishing Pattern:**

- Each collector implements `PointCollector` or `ContinuousCollector` interfaces
- Collectors create `MetricEvent` objects and publish directly to the bus
- No intermediate snapshot aggregation or publisher layer
- Collectors run independently at their own optimal intervals

**Example Collector Publishing:**

```go
func (c *CPUCollector) Collect(ctx context.Context) (any, error) {
    cpuData, err := c.collectCPUStats()
    if err != nil {
        return nil, err
    }
    
    // Create and publish event directly
    event := metrics.MetricEvent{
        Timestamp:   time.Now(),
        Source:      "performance-collector",
        NodeName:    c.nodeName,
        ClusterName: c.clusterName,
        MetricType:  metrics.MetricTypeCPU,
        EventType:   metrics.EventTypeGauge,
        Data:        cpuData,
    }
    
    // Direct bus publishing - no intermediate layers
    if err := c.publisher.Publish(event); err != nil {
        return cpuData, fmt.Errorf("failed to publish CPU metrics: %w", err)
    }
    
    return cpuData, nil
}
```

### 2. Metrics Bus (`pkg/metrics/bus.go`)

**Purpose**: Efficient event routing and distribution

- **Buffered Distribution**: Configurable buffer with overflow protection
- **Consumer Isolation**: Dedicated channels per consumer to prevent blocking
- **Batching**: Automatic event batching for efficiency
- **Health Monitoring**: Per-consumer health tracking and statistics

**Key Features:**

```go
type BusConfig struct {
    BufferSize    int           // Event buffer size (default: 10000)
    FlushInterval time.Duration // Batch flush interval (default: 1s)
    MaxBatchSize  int          // Max events per batch (default: 100)
    DropPolicy    DropPolicy   // Buffer overflow handling
}
```

### 3. Consumer Layer

#### OpenTelemetry Consumer (`pkg/metrics/consumers/otel/`)

- **Consumer-Managed Tags**: Adds OpenTelemetry-specific resource attributes and labels
- **Semantic Conventions**: Maps system metrics to OpenTelemetry standard conventions
- **OTLP Export**: Native gRPC export with compression and retry logic
- **Dual Export Strategy**: Special handling for kernel messages:
  - **MetricTransformer**: Converts all metrics including kernel message counts to OTEL format
  - **LogTransformer**: Converts kernel messages to OTEL log records preserving full content
  - Both transformers share the same OTLP endpoint configuration
  - Provides monitoring (via metrics) and debugging (via logs) simultaneously
- **Health Monitoring**: Built-in health reporting and error tracking

#### Debug Consumer (`pkg/metrics/consumers/debug/`)

- **Development Tool**: Human-readable logging of metric events
- **No Tagging**: Simple event logging without backend-specific formatting
- **Configurable Output**: JSON or text format with filtering options

## Event Structure

### Simplified MetricEvent

The core event structure contains only essential data:

```go
type MetricEvent struct {
    // Event metadata (no tags!)
    Timestamp   time.Time
    Source      string      // "performance-collector"
    NodeName    string      // From cluster context
    ClusterName string      // From cluster context
    
    // Metric identification
    MetricType  MetricType  // cpu, memory, disk, etc.
    EventType   EventType   // gauge, counter, histogram
    
    // Raw metric data
    Data        any         // Actual performance data
}
```

**Key Changes from Previous Architecture:**

- ❌ **Removed**: `Tags` field - consumers add their own tags
- ✅ **Simplified**: Only essential event metadata
- ✅ **Clean**: No presentation logic in core events

### Event Types

| Event Type | Description | Collectors Using |
|------------|-------------|------------------|
| `EventTypeGauge` | Point-in-time values | CPU, Memory, Load, Disk I/O, Network I/O |
| `EventTypeCounter` | Monotonically increasing | System calls, TCP stats, Kernel events |
| `EventTypeHistogram` | Distribution of values | Future: latency distributions |

## Consumer-Specific Tagging

### OpenTelemetry Consumer Tags

The OpenTelemetry consumer adds its own resource attributes and metric labels:

```go
// Resource attributes (service-level)
resource := resource.NewWithAttributes(
    attribute.String("telemetry.distro.name", "antimetal-agent"), // OpenTelemetry semantic convention
    semconv.ServiceName("antimetal-agent"),
    semconv.ServiceVersion(config.ServiceVersion),
    attribute.String("node.name", event.NodeName),
    attribute.String("cluster.name", event.ClusterName),
)

// Metric labels (dynamic, per-metric)
func (t *Transformer) transformCPUMetrics(event MetricEvent) {
    cpuData := event.Data.([]CPUStats)
    
    for _, cpu := range cpuData {
        // Consumer adds CPU-specific labels
        labels := []attribute.KeyValue{
            attribute.String("cpu", fmt.Sprintf("cpu%d", cpu.CPUIndex)),
            attribute.String("state", "user"),
        }
        
        // Create OpenTelemetry metric with consumer-managed labels
        metric := newGaugeMetric("system.cpu.utilization", cpu.User, labels)
        batch = append(batch, metric)
    }
}
```

### Debug Consumer Tags

The debug consumer doesn't use tags - it simply logs events:

```go
func (c *DebugConsumer) processEvent(event MetricEvent) {
    // No tags - just log the event structure
    c.logger.Info("Metric event received",
        "type", event.MetricType,
        "source", event.Source,
        "node", event.NodeName,
        "cluster", event.ClusterName,
        "data_type", reflect.TypeOf(event.Data).String(),
    )
}
```

## Data Flow

### 1. Independent Collector Operation

```go
// CPU Collector runs every 1 second
go func() {
    ticker := time.NewTicker(1 * time.Second)
    for range ticker.C {
        cpuCollector.Collect(ctx) // Publishes directly to bus
    }
}()

// Disk Collector runs every 5 seconds
go func() {
    ticker := time.NewTicker(5 * time.Second)
    for range ticker.C {
        diskCollector.Collect(ctx) // Independent of CPU collector
    }
}()

// Hardware Info Collector runs once at startup
hardwareCollector.Collect(ctx) // No ongoing updates needed
```

### 2. Direct Bus Publishing

```go
// No snapshot aggregation - direct event creation
event := metrics.MetricEvent{
    Timestamp:   time.Now(),
    Source:      "performance-collector",
    NodeName:    c.nodeName,        // From collector context
    ClusterName: c.clusterName,     // From collector context
    MetricType:  metrics.MetricTypeCPU,
    EventType:   metrics.EventTypeGauge,
    Data:        cpuStats,          // Raw collector data
}

// Direct publish to bus - no intermediate layers
return c.bus.Publish(event)
```

### 3. Consumer-Specific Processing

```go
// OpenTelemetry Consumer adds its own context
func (c *OTelConsumer) processEvent(event MetricEvent) error {
    // Transform with OpenTelemetry semantics
    otelMetrics := c.transformer.Transform(event)
    
    // Add consumer-specific resource attributes
    otelMetrics = c.addResourceAttributes(otelMetrics, event)
    
    // Export via OTLP
    return c.exporter.Export(ctx, otelMetrics)
}

// Debug Consumer logs without modification
func (c *DebugConsumer) processEvent(event MetricEvent) error {
    c.logger.Info("Event received", 
        "metric_type", event.MetricType,
        "timestamp", event.Timestamp,
        "data_size", c.getDataSize(event.Data),
    )
    return nil
}
```

## Configuration

### CLI Flags

```bash
# Core metrics pipeline
--enable-metrics                     # Enable metrics pipeline (default: false)
--metrics-publish-interval 30s       # Collector coordination interval

# OpenTelemetry consumer
--enable-otel                        # Enable OpenTelemetry consumer
--otel-endpoint localhost:4317       # OTLP gRPC endpoint
--otel-insecure                      # Disable TLS
--otel-service-name antimetal-agent  # Service name
--otel-service-version v1.0.0        # Service version

# Debug consumer
--enable-debug-consumer              # Enable debug logging consumer
--debug-log-level 2                  # Debug verbosity level
```

### Configuration Structure

```go
// Simplified configuration without global tagging
type Config struct {
    Enabled       bool         // Enable metrics pipeline
    Bus           BusConfig    // Bus configuration only
    OpenTelemetry otel.Config  // OpenTelemetry consumer config
}

// No global tagging - consumers manage their own tags
type BusConfig struct {
    BufferSize    int           // Event buffer size
    FlushInterval time.Duration // Batch flush interval
    MaxBatchSize  int          // Max events per batch
    DropPolicy    DropPolicy   // Buffer overflow policy
}

// Consumer-specific OpenTelemetry configuration
type otel.Config struct {
    Enabled        bool              // Enable OTLP export
    Endpoint       string            // OTLP gRPC endpoint
    ServiceName    string            // Service name
    ServiceVersion string            // Service version
    GlobalTags     []string          // Consumer-managed tags
    // ... other OTLP-specific settings
}
```

## Performance Characteristics

### Benefits of Simplified Architecture

**Reduced Memory Usage:**

- No large `Snapshot` objects created or stored
- No intermediate publisher buffers
- Direct event publishing eliminates copying

**Better Performance:**

- Collectors can run at optimal intervals (CPU: 1s, Disk: 5s, Hardware: once)
- No forced synchronization or snapshot aggregation
- Immediate event publishing reduces latency

**Improved Reliability:**

- Collector failures don't affect other collectors
- No single point of failure in publisher layer
- Consumer failures are isolated

### Benchmarks

- **Event throughput**: ~15,000 events/second (improved from 10,000)
- **Memory usage**: ~30MB for full pipeline (reduced from 50MB)  
- **CPU overhead**: <1.5% additional CPU usage (improved from 2%)
- **Latency**: Sub-millisecond event publishing (no snapshot delays)

## Migration from Previous Architecture

### Removed Components

❌ **Publisher Layer** (`pkg/performance/publisher.go`):

- `MetricsPublisher` - eliminated entirely
- `PublishSnapshot()` - no longer needed
- `mergeTags()` - consumers handle their own tags
- `PublisherConfig.Tags` - global tagging removed

❌ **Snapshot Concept**:

- `Snapshot` struct - eliminated monolithic aggregation
- Forced collector synchronization removed
- Snapshot-based publishing removed

### Updated Components

✅ **Performance Manager**: Simplified to basic collector coordination
✅ **Collectors**: Now publish directly to bus with full context
✅ **Bus**: Unchanged - still handles routing and distribution
✅ **Consumers**: Enhanced with their own tagging and formatting logic

## Consumer Development Guide

### Adding Custom Consumers

New consumers implement the `Consumer` interface:

```go
type Consumer interface {
    Name() string
    Start(events <-chan MetricEvent) error
    Stop() error
    Health() ConsumerHealth
}
```

**Example: Prometheus Consumer**

```go
type PrometheusConsumer struct {
    config      PrometheusConfig
    client      *http.Client
    transformer *PrometheusTransformer
    logger      logr.Logger
}

func (c *PrometheusConsumer) Start(events <-chan MetricEvent) error {
    go func() {
        for event := range events {
            // Add Prometheus-specific labels
            labels := c.createPrometheusLabels(event)
            
            // Transform to Prometheus format
            samples := c.transformer.Transform(event, labels)
            
            // Send via remote write
            if err := c.sendRemoteWrite(samples); err != nil {
                c.logger.Error(err, "Failed to export to Prometheus")
            }
        }
    }()
    return nil
}

func (c *PrometheusConsumer) createPrometheusLabels(event MetricEvent) map[string]string {
    // Consumer manages its own labeling strategy
    return map[string]string{
        "source":   event.Source,
        "node":     event.NodeName,
        "cluster":  event.ClusterName,
        "job":      "antimetal-agent",
        "instance": fmt.Sprintf("%s:%d", event.NodeName, 9100),
    }
}
```

## Troubleshooting

### Common Issues

**Missing Metrics:**

```bash
# Check collector publishing
--zap-log-level debug

# Verify bus statistics
curl localhost:8080/metrics | grep metrics_bus

# Check consumer health
curl localhost:8080/healthz
```

**Memory Issues:**

```bash
# Reduce buffer size (much smaller needed now)
# No large snapshots being created
# Individual events are ~1KB each vs ~100KB snapshots
```

**Consumer Failures:**

```bash
# Consumer failures are isolated
# Check individual consumer health via /healthz
# Other consumers continue working normally
```

## Future Enhancements

### Planned Features

- [ ] Prometheus Consumer with native remote write
- [ ] Custom HTTP Consumer for proprietary backends
- [ ] Metric sampling strategies for high-volume environments
- [ ] Additional semantic conventions for container metrics

### Extension Points

- **Custom Transformers**: Backend-specific data transformation
- **Alternative Publishers**: Non-performance data sources
- **Protocol Support**: Additional export protocols beyond gRPC

## Related Documentation

- [Performance Collectors](Performance-Collectors.md)
- [OpenTelemetry Integration](OpenTelemetry-Integration.md)
- [Configuration Guide](Configuration-Guide.md)
- [Architecture Overview](Architecture-Overview.md)
