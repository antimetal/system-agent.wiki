# Metrics Pipeline Architecture

## Overview

The system-agent implements a comprehensive metrics pipeline that exports performance and system data using OpenTelemetry standards via OTLP gRPC protocol. This architecture provides observability integration with modern telemetry stacks while maintaining high performance and reliability.

## Architecture Components

### 1. Event-Driven Pipeline

```mermaid
graph TD
    A[Performance Collectors] --> B[Metrics Publisher]
    B --> C[Event Bus]
    C --> D[Metrics Router]
    D --> E[OpenTelemetry Consumer]
    D --> I[Prometheus Consumer]
    D --> J[Custom HTTP Consumer]
    E --> F[OTLP gRPC Exporter]
    I --> K[Prometheus Remote Write]
    J --> L[Custom HTTP Endpoint]
    F --> G[OpenTelemetry Collector]
    K --> M[Prometheus Server]
    L --> N[Custom Backend]
    G --> H[Observability Backends]
    
    subgraph "Performance Layer"
        A
        B
    end
    
    subgraph "Routing Layer"
        C
        D
    end
    
    subgraph "Export Layer"
        E
        I
        J
        F
        K
        L
    end
    
    subgraph "External"
        G
        H
        M
        N
    end
```

### 2. Core Components

#### Metrics Publisher (`pkg/performance/publisher.go`)
- **Purpose**: Bridges performance collectors to the metrics pipeline
- **Responsibilities**: 
  - Publishes snapshots from performance collectors as metric events
  - Handles publication intervals and timing
  - Manages lifecycle integration with performance manager

#### Event Bus (`pkg/metrics/bus.go`)
- **Purpose**: Buffered event distribution mechanism
- **Features**:
  - Configurable buffer size for backpressure handling
  - Non-blocking publish operations with overflow protection
  - Multiple subscriber support
- **Configuration**:
  ```go
  type BusConfig struct {
      BufferSize int // Default: 1000 events
  }
  ```

#### Metrics Router (`pkg/metrics/router.go`)
- **Purpose**: Central orchestrator for metrics pipeline
- **Responsibilities**:
  - Consumer registration and lifecycle management
  - Event distribution to registered consumers
  - Global tagging and metadata enrichment
- **Implementation**: Implements `manager.Runnable` for Kubernetes controller integration

#### OpenTelemetry Consumer (`pkg/metrics/consumers/otel/`)
- **Purpose**: OTLP gRPC export implementation
- **Components**:
  - `consumer.go` - Main consumer implementation
  - `transformer.go` - Semantic conventions mapping
  - `config.go` - Configuration management
  - `types.go` - Local type definitions

#### Alternative Consumers (Future Extensions)

**Prometheus Consumer (`pkg/metrics/consumers/prometheus/`)**
- **Purpose**: Direct Prometheus remote write export
- **Features**: 
  - Native Prometheus metric format conversion
  - Remote write protocol support
  - Label optimization for Prometheus time series
- **Use Case**: Direct integration without OpenTelemetry Collector overhead

**Custom HTTP Consumer (`pkg/metrics/consumers/http/`)**
- **Purpose**: Generic HTTP endpoint export
- **Features**:
  - Configurable HTTP endpoints and authentication
  - JSON/protobuf payload formats
  - Custom metric transformation plugins
- **Use Case**: Integration with proprietary monitoring systems or custom dashboards

## Data Flow

### 1. Event Creation
```go
// Performance collectors create snapshots
snapshot := &performance.Snapshot{
    Timestamp: time.Now(),
    // ... metric data
}

// Publisher converts to metric events
event := metrics.MetricEvent{
    Timestamp:   snapshot.Timestamp,
    Source:      "performance-collector",
    MetricType:  "cpu", // or memory, disk, etc.
    Data:        snapshot.CPU,
    Tags:        globalTags,
}
```

### 2. Event Routing
```go
// Router publishes to event bus
router.Publish(event)

// Bus distributes to all consumers
for _, consumer := range consumers {
    select {
    case consumer.eventsChan <- event:
    default:
        // Handle backpressure
    }
}
```

### 3. OpenTelemetry Export
```go
// Consumer processes events
func (c *Consumer) processEvent(event MetricEvent) error {
    // Transform to OpenTelemetry format
    otelMetrics := c.transformer.Transform(event)
    
    // Export via OTLP gRPC
    return c.exporter.Export(ctx, otelMetrics)
}
```

## OpenTelemetry Implementation

### Semantic Conventions Mapping

The transformer maps system performance data to OpenTelemetry semantic conventions:

| System Metric | OpenTelemetry Convention | Instrument Type |
|---------------|-------------------------|-----------------|
| CPU Usage | `system.cpu.utilization` | Gauge |
| Memory Usage | `system.memory.usage` | Gauge |
| Memory Utilization | `system.memory.utilization` | Gauge |
| Disk I/O | `system.disk.io` | Counter |
| Network I/O | `system.network.io` | Counter |
| Process Count | `system.processes.count` | Gauge |
| Load Average | `system.cpu.load_average` | Gauge |

### Resource Attributes

Standard resource attributes are applied to all metrics:

```go
resource := resource.NewWithAttributes(
    "",
    semconv.ServiceName(config.ServiceName),
    semconv.ServiceVersion(config.ServiceVersion),
    attribute.String("service.instance.id", instanceID),
)
```

### Metric Labels

Dynamic labels are extracted from metric data:

- **CPU metrics**: `cpu` (core number), `state` (user, system, idle, etc.)
- **Memory metrics**: `state` (used, free, available, etc.)
- **Disk metrics**: `device`, `direction` (read, write)
- **Network metrics**: `interface`, `direction` (receive, transmit)

## Configuration

### CLI Configuration
```bash
# Enable metrics pipeline
--enable-metrics

# OpenTelemetry configuration
--enable-otel
--otel-endpoint localhost:4317
--otel-insecure  # For development
--otel-compression gzip
--otel-timeout 30s
--otel-service-name antimetal-agent
--otel-service-version v1.0.0

# Performance collection interval
--metrics-publish-interval 30s
```

### Environment Variables
```bash
# Core flags
export ENABLE_METRICS=true
export ENABLE_OTEL=true

# OTLP standard variables
export OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=http://collector:4317
export OTEL_SERVICE_NAME=antimetal-agent
export OTEL_SERVICE_VERSION=v1.0.0

# Custom configuration
export METRICS_PUBLISH_INTERVAL=30s
```

### Configuration Structure
```go
type Config struct {
    Enabled bool
    Router  RouterConfig
    OpenTelemetry otel.Config
    Performance   PerformanceConfig
}

type otel.Config struct {
    Enabled       bool
    Endpoint      string
    Insecure      bool
    Compression   string
    Timeout       time.Duration
    ServiceName   string
    ServiceVersion string
    GlobalTags    []string
    RetryConfig   RetryConfig
}
```

## Error Handling and Reliability

### Consumer Health Monitoring
```go
type ConsumerHealth struct {
    Healthy     bool
    LastError   error
    EventsCount uint64
    ErrorsCount uint64
}
```

### Retry Logic
- Exponential backoff for failed OTLP exports
- Configurable retry limits and timeouts
- Circuit breaker pattern for persistent failures

### Graceful Degradation
- Non-blocking event publishing with overflow protection
- Consumer failures don't affect other pipeline components
- Performance collection continues even if export fails

## Performance Characteristics

### Benchmarks
- **Event throughput**: ~10,000 events/second per consumer
- **Memory usage**: ~50MB for full pipeline with 1000-event buffer
- **CPU overhead**: <2% additional CPU usage on target systems
- **Network efficiency**: Batched OTLP exports with gzip compression

### Scaling Considerations
- Buffer sizes can be adjusted based on memory constraints
- Multiple consumers can be registered for different backends
- OTLP compression reduces network bandwidth by ~70%

## Testing and Validation

### Integration Testing
The repository includes a complete testing environment:

```yaml
# docker-compose.yml
version: '3.8'
services:
  otel-collector:
    image: otel/opentelemetry-collector-contrib:latest
    ports:
      - "4317:4317"  # OTLP gRPC
      - "8889:8889"  # Prometheus metrics
  
  prometheus:
    image: prom/prometheus:latest
    ports:
      - "9090:9090"
```

### Test Coverage
- Unit tests for all pipeline components
- Integration tests with real OpenTelemetry Collector
- End-to-end validation with Prometheus backend
- Error injection testing for failure scenarios

## Migration Guide

### From Previous Datadog Implementation

**Before (Datadog):**
```bash
--enable-datadog
--datadog-host 127.0.0.1
--datadog-port 8125
--datadog-namespace antimetal.agent
```

**After (OpenTelemetry):**
```bash
--enable-otel
--otel-endpoint localhost:4317
--otel-service-name antimetal-agent
```

### Backend Integration

**Direct OpenTelemetry Collector:**
- Configure OTLP receiver on port 4317
- Export to any supported backend (Prometheus, Grafana, Datadog, etc.)

**Datadog via Collector:**
```yaml
exporters:
  datadog:
    api:
      key: ${DD_API_KEY}
      site: datadoghq.com
```

**Prometheus via Collector:**
```yaml
exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
    namespace: "antimetal"
```

## Future Enhancements

### Planned Features
- [ ] Prometheus Consumer with direct remote write support
- [ ] Custom HTTP Consumer for proprietary monitoring systems  
- [ ] Trace correlation with distributed tracing
- [ ] Custom metric definitions via configuration
- [ ] Sampling strategies for high-volume metrics
- [ ] Additional semantic conventions for Kubernetes metrics

### Extension Points

#### Adding Custom Consumers

The metrics pipeline is designed for extensibility. New consumers can be added by implementing the `metrics.Consumer` interface:

```go
// Consumer interface for metrics export
type Consumer interface {
    Name() string
    Start(events <-chan MetricEvent) error  // Channel-based event consumption
    Stop() error                           // Graceful shutdown
    Health() ConsumerHealth
}
```

**Example: Prometheus Consumer Implementation**
```go
// pkg/metrics/consumers/prometheus/consumer.go
type Consumer struct {
    config     Config
    logger     logr.Logger
    client     *http.Client
    transformer *PrometheusTransformer
    events     <-chan MetricEvent
}

func (c *Consumer) Start(events <-chan MetricEvent) error {
    c.events = events
    go c.eventLoop()
    return nil
}

func (c *Consumer) eventLoop() {
    for event := range c.events {
        // Transform to Prometheus format
        samples := c.transformer.Transform(event)
        
        // Send via remote write
        if err := c.sendRemoteWrite(samples); err != nil {
            c.logger.Error(err, "Failed to send metrics")
        }
    }
}
```

**Registration Pattern**
```go
// Register consumer in main.go
if config.Metrics.Prometheus.Enabled {
    prometheusConsumer := prometheus.NewConsumer(config.Metrics.Prometheus, logger)
    router.RegisterConsumer(prometheusConsumer)
}
```

#### Custom Export Formats

- **Custom Transformers**: Extend semantic conventions mapping for domain-specific formats
- **Protocol Support**: Add new export protocols (HTTP, TCP, UDP, message queues)
- **Custom Publishers**: Alternative data sources beyond performance collectors

## Troubleshooting

### Common Issues

**Connection Failures:**
```bash
# Check collector connectivity
curl -v http://localhost:4317

# Verify TLS settings
--otel-insecure  # For HTTP endpoints
```

**High Memory Usage:**
```bash
# Reduce buffer size
export METRICS_BUS_BUFFER_SIZE=100
```

**Missing Metrics:**
```bash
# Enable debug logging
--zap-log-level debug

# Check consumer health
# Metrics exposed on /healthz endpoint
```

### Debug Logging
```bash
# Enable detailed pipeline logging
--zap-log-level debug --enable-metrics --enable-otel
```

## Related Documentation

- [Performance Collectors](Performance-Collectors.md)
- [OpenTelemetry Configuration](Configuration-Guide.md)
- [Troubleshooting Guide](Troubleshooting.md)
- [Architecture Overview](Architecture-Overview.md)