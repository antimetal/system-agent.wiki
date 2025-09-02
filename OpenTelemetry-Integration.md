# OpenTelemetry Integration Guide

## Quick Start

The system-agent exports metrics to OpenTelemetry Collector via OTLP gRPC protocol. This guide covers setup, configuration, and common integration patterns.

## Basic Setup

### 1. Enable OpenTelemetry Export

```bash
./system-agent \
  --enable-metrics \
  --enable-otel \
  --otel-endpoint localhost:4317
```

### 2. OpenTelemetry Collector Configuration

Create `collector.yaml`:

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317

processors:
  batch:
    timeout: 1s
    send_batch_size: 1024

exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
    namespace: "antimetal"

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [prometheus]
```

### 3. Run Collector

```bash
docker run -v $(pwd)/collector.yaml:/etc/collector.yaml \
  -p 4317:4317 -p 8889:8889 \
  otel/opentelemetry-collector-contrib:latest \
  --config=/etc/collector.yaml
```

## Configuration Options

### Configuration Structure

The OpenTelemetry consumer uses a comprehensive configuration structure defined in `pkg/metrics/consumers/otel/config.go`:

```go
// Config configures the OpenTelemetry metrics consumer
type Config struct {
    // Core settings
    Enabled bool // Enable/disable the consumer
    
    // OTLP gRPC configuration
    Endpoint    string            // OTLP gRPC endpoint (default: localhost:4317)
    Insecure    bool             // Disable TLS (default: false)
    Headers     map[string]string // gRPC metadata headers
    Compression string            // Compression: "gzip" or "none"
    Timeout     time.Duration     // Export timeout (default: 30s)
    
    // Retry configuration
    RetryConfig RetryConfig
    
    // Resource attributes
    ServiceName    string   // Service name (default: antimetal-agent)
    ServiceVersion string   // Service version
    GlobalTags     []string // Global tags for all metrics
    
    // Advanced batching options
    BatchTimeout time.Duration // Max time between batches (default: 10s)
    MaxBatchSize int           // Maximum metrics per batch (default: 500)
    MaxQueueSize int           // Maximum queued metrics (default: 10000)
}

// RetryConfig configures retry behavior for failed exports
type RetryConfig struct {
    Enabled        bool          // Enable retry logic (default: true)
    MaxRetries     int           // Maximum retries (default: 3)
    InitialBackoff time.Duration // Initial backoff (default: 1s)
    MaxBackoff     time.Duration // Maximum backoff (default: 30s)
    BackoffFactor  float64       // Backoff multiplier (default: 2.0)
}
```

### Command Line Flags

| Flag | Default | Description |
|------|---------|-------------|
| `--enable-metrics` | `false` | Enable metrics pipeline for external monitoring systems |
| `--enable-otel` | `false` | Enable OpenTelemetry metrics consumer |
| `--otel-endpoint` | `localhost:4317` | OpenTelemetry OTLP gRPC endpoint |
| `--otel-insecure` | `false` | Disable TLS for OpenTelemetry connection |
| `--otel-compression` | `gzip` | OpenTelemetry compression: gzip or none |
| `--otel-timeout` | `30s` | OpenTelemetry export timeout |
| `--otel-service-name` | `antimetal-agent` | OpenTelemetry service name |
| `--otel-service-version` | `""` | OpenTelemetry service version |
| `--metrics-publish-interval` | `30s` | Interval for publishing performance metrics |

### Environment Variables

Environment variables override CLI flags with the following precedence:

```bash
# Enable metrics pipeline
export ENABLE_METRICS=true
export ENABLE_OTEL=true

# OpenTelemetry-specific OTLP configuration
export OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=http://collector:4317
export OTEL_EXPORTER_OTLP_METRICS_INSECURE=true
export OTEL_EXPORTER_OTLP_METRICS_COMPRESSION=gzip

# Service identification
export OTEL_SERVICE_NAME=antimetal-agent
export OTEL_SERVICE_VERSION=v1.0.0
```

**Note**: The agent uses metrics-specific OTLP environment variables (`OTEL_EXPORTER_OTLP_METRICS_*`) rather than generic OTLP variables, following OpenTelemetry specification for signal-specific configuration.

## Exported Metrics

### System Performance Metrics

The agent exports comprehensive system metrics following OpenTelemetry semantic conventions. Metrics are generated from the following collector types defined in `pkg/performance/types.go`:

#### Load Metrics (MetricTypeLoad)

- `system.cpu.load_average.1m` - System load average over 1 minute
- `system.cpu.load_average.5m` - System load average over 5 minutes  
- `system.cpu.load_average.15m` - System load average over 15 minutes
- `system.processes.count` - Number of running processes
  - Labels: `state=running`
- `system.uptime` - System uptime in seconds

#### Memory Metrics (MetricTypeMemory)

- `system.memory.usage` - Memory usage in bytes
  - Labels: `state` (free, used, available, buffers, cached)
- `system.memory.swap_usage` - Swap usage in bytes (if swap enabled)
  - Labels: `state` (free, used)

#### CPU Metrics (MetricTypeCPU)

- `system.cpu.utilization` - CPU utilization by state and core
  - Labels: `cpu` (core number), `state` (user, system, idle, iowait, steal)

#### Process Metrics (MetricTypeProcess)

- `system.processes.count` - Total number of processes
- `system.memory.usage` - Memory usage by processes
  - Labels: `state=processes`

#### Disk Metrics (MetricTypeDisk)

- `system.disk.operations` - Disk I/O operations count
  - Labels: `device`, `direction` (read, write)
- `system.disk.io` - Disk I/O bytes transferred
  - Labels: `device`, `direction` (read, write)

#### Network Metrics (MetricTypeNetwork)

- `system.network.io` - Network I/O bytes
  - Labels: `device` (interface), `direction` (receive, transmit)
- `system.network.packets` - Network packet counts
  - Labels: `device` (interface), `direction` (receive, transmit)
- `system.network.errors` - Network error counts
  - Labels: `device` (interface), `direction` (receive, transmit)

#### TCP Metrics (MetricTypeTCP)

- `system.network.connections` - TCP connections by state
  - Labels: `protocol=tcp`, `state` (ESTABLISHED, TIME_WAIT, etc.)

#### System Metrics (MetricTypeSystem)

- `system.interrupts` - System interrupts counter
- `system.context_switches` - System context switches counter

#### Kernel Metrics (MetricTypeKernel)

- `system.kernel.messages` - Kernel messages by severity
  - Labels: `severity` (severity_0 through severity_7)

#### Hardware Info Metrics (MetricType*Info)

- `MetricTypeCPUInfo` - CPU hardware information (resource attributes)
- `MetricTypeMemoryInfo` - Memory hardware information (resource attributes)
- `MetricTypeDiskInfo` - Disk hardware information (resource attributes)
- `MetricTypeNetworkInfo` - Network hardware information (resource attributes)

#### NUMA Metrics (MetricTypeNUMAStats)

- `system.memory.usage` - NUMA node memory usage
  - Labels: `numa_node` (node ID), `state=free`

### Resource Attributes

All metrics include standard OpenTelemetry resource attributes automatically applied by the transformer:

```yaml
resource:
  service.name: "antimetal-agent"        # From --otel-service-name or OTEL_SERVICE_NAME
  service.version: "v1.0.0"              # From --otel-service-version or OTEL_SERVICE_VERSION
  service.instance.id: "antimetal-agent" # From event.Source field
  host.name: "node-name"                 # From NODE_NAME environment variable
  k8s.cluster.name: "cluster-name"       # From cluster provider discovery
```

Additional attributes are dynamically added based on the metric event context:

- Custom tags from `event.Tags` map are included as attributes
- Hardware-specific attributes for device-level metrics (CPU core, disk device, network interface)
- State-based attributes for metrics with multiple states (memory usage, TCP connections)

### Integration Architecture

The OpenTelemetry integration uses a layered architecture connecting the metrics pipeline to OTLP export:

#### OtelConsumerAdapter Bridge

```go
// Located in cmd/main.go
type OtelConsumerAdapter struct {
    consumer *otel.Consumer
}
```

The adapter bridges between the generic `metrics.Consumer` interface and the OpenTelemetry-specific `otel.Consumer`, providing:

- Event channel conversion from `metrics.MetricEvent` to `otel.MetricEvent`
- Health status mapping between interface types
- Lifecycle management (Start/Stop) coordination

#### MetricsPublisher Integration

The OpenTelemetry consumer integrates with the performance monitoring system via:

1. **Performance Manager** - Collects system metrics from /proc and /sys
2. **MetricsPublisher** - Routes events to registered consumers
3. **Router** - Manages consumer registration and event distribution
4. **OtelConsumer** - Transforms events to OTLP format and exports via gRPC

#### Event Enrichment Pipeline

```go
// Event flow: Performance Collectors -> Publisher -> Router -> Consumer -> OTLP
MetricEvent {
    Timestamp:   time.Time
    Source:      string       // Service instance identifier
    NodeName:    string       // Kubernetes node name
    ClusterName: string       // Kubernetes cluster name
    MetricType:  MetricType   // Collector type (load, memory, cpu, etc.)
    EventType:   EventType    // Event classification
    Data:        interface{}  // Typed metric data
    Tags:        map[string]string // Custom enrichment tags
}
```

Global tags are applied during configuration build:

- `service:antimetal-agent` - Service identification
- `version:<build-version>` - Agent version from build-time ldflags

## Integration Patterns

### Prometheus Integration

Export to Prometheus via OpenTelemetry Collector:

```yaml
exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
    namespace: "antimetal"
    resource_to_telemetry_conversion:
      enabled: true
```

Prometheus scrape configuration:

```yaml
scrape_configs:
  - job_name: 'antimetal-agent'
    static_configs:
      - targets: ['collector:8889']
```

### Grafana Integration

Direct OTLP export to Grafana:

```bash
--otel-endpoint grafana-agent:4317
```

Or via Grafana Alloy:

```yaml
otelcol.receiver.otlp "antimetal" {
  grpc {
    endpoint = "0.0.0.0:4317"
  }
  
  output {
    metrics = [otelcol.exporter.prometheus.default.input]
  }
}
```

### Datadog Integration

Export to Datadog via OpenTelemetry Collector:

```yaml
exporters:
  datadog:
    api:
      key: ${DD_API_KEY}
      site: datadoghq.com
    
    # Map OpenTelemetry metrics to Datadog
    hostname: ${DD_HOST}
    tags:
      - "env:production"
      - "service:antimetal-agent"

processors:
  resource:
    attributes:
      - key: host.name
        from_attribute: service.instance.id
        action: insert

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [resource, batch]
      exporters: [datadog]
```

### Multi-Backend Export

Send metrics to multiple backends:

```yaml
exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
  
  datadog:
    api:
      key: ${DD_API_KEY}
  
  jaeger:
    endpoint: "jaeger:14250"

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [prometheus, datadog, jaeger]
```

## Production Deployment

### Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: antimetal-agent
spec:
  selector:
    matchLabels:
      app: antimetal-agent
  template:
    metadata:
      labels:
        app: antimetal-agent
    spec:
      containers:
      - name: agent
        image: antimetal/system-agent:latest
        args:
          - --enable-metrics
          - --enable-otel
          - --otel-endpoint=otel-collector:4317
          - --otel-service-name=antimetal-agent
        env:
        - name: NODE_NAME
          valueFrom:
            fieldRef:
              fieldPath: spec.nodeName
        - name: OTEL_SERVICE_VERSION
          value: "v1.0.0"
```

### TLS Configuration

For production, enable TLS:

```bash
# Remove --otel-insecure flag
./system-agent \
  --enable-metrics \
  --enable-otel \
  --otel-endpoint https://collector.company.com:4317
```

Collector TLS configuration:

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
        tls:
          cert_file: /etc/ssl/cert.pem
          key_file: /etc/ssl/key.pem
```

### Authentication

Add authentication headers:

```yaml
processors:
  headers:
    headers:
      authorization: "Bearer ${API_TOKEN}"

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [headers, batch]
      exporters: [prometheus]
```

## Monitoring and Observability

### Consumer Health Monitoring

The agent provides comprehensive health monitoring for the OpenTelemetry consumer via the ConsumerHealth system defined in `pkg/metrics/consumers/otel/consumer.go`:

#### Health Data Structure

```go
type ConsumerHealth struct {
    Healthy     bool          // Overall health status
    LastError   error         // Most recent error (if any)
    EventsCount uint64        // Total events processed successfully
    ErrorsCount uint64        // Total error count
}
```

#### Health Status Tracking

The consumer tracks health metrics using atomic operations for thread-safe access:

- `eventsProcessed` - Incremented for each successfully processed event
- `errorsCount` - Incremented for each processing or export error
- `healthy` - Atomic boolean updated based on export success/failure
- `lastError` - Atomic pointer to most recent error for debugging

#### Health Endpoint Access

```bash
curl http://localhost:8081/healthz
```

Response includes detailed consumer health information:

```json
{
  "status": "healthy",
  "consumers": {
    "opentelemetry": {
      "healthy": true,
      "events_processed": 1250,
      "errors": 2,
      "last_error": null
    }
  }
}
```

#### Health Integration with Metrics Router

The health status integrates with the router's consumer management:

1. Router calls `consumer.Health()` for status reports
2. Adapter maps between `otel.ConsumerHealth` and `metrics.ConsumerHealth` types
3. Health endpoint aggregates all consumer statuses for monitoring
4. Unhealthy consumers are logged with error details for troubleshooting

#### Health Monitoring Best Practices

- Monitor the `ErrorsCount` field for increasing error rates
- Check `LastError` field for specific failure reasons  
- Track `EventsCount` to verify metric flow
- Set up alerts when `Healthy` status becomes false

### Retry and Error Handling

The OpenTelemetry consumer implements comprehensive retry and error handling based on the `RetryConfig` structure:

#### Retry Configuration Options

```go
type RetryConfig struct {
    Enabled        bool          // Enable retry logic (default: true)
    MaxRetries     int           // Maximum retries (default: 3)  
    InitialBackoff time.Duration // Initial backoff (default: 1s)
    MaxBackoff     time.Duration // Maximum backoff (default: 30s)
    BackoffFactor  float64       // Backoff multiplier (default: 2.0)
}
```

#### Exponential Backoff Algorithm

The retry system implements exponential backoff with jitter:

1. **Initial Attempt** - Immediate export attempt
2. **First Retry** - Wait `InitialBackoff` (1s) then retry
3. **Subsequent Retries** - Wait `backoff * BackoffFactor` up to `MaxBackoff`
4. **Max Attempts** - Stop after `MaxRetries` attempts (3 by default)

#### Error Handling Strategy

The consumer handles different error types appropriately:

**Transient Errors** (retried):

- Network connection failures
- gRPC UNAVAILABLE status
- Temporary collector overload
- TLS handshake timeouts

**Permanent Errors** (not retried):

- Invalid OTLP data format
- Authentication failures  
- gRPC INVALID_ARGUMENT status
- Configuration errors

**Recovery Behavior**:

- Failed events are logged with error details
- Consumer health status updates to reflect failures
- Successful retry resets error counters
- Circuit breaker prevents cascade failures

#### Error Recovery and Circuit Breaker

```go
// Pseudo-code for error recovery logic
if err := exportBatch(batch); err != nil {
    if isRetryableError(err) && attempt < maxRetries {
        backoff := min(initialBackoff * math.Pow(backoffFactor, attempt), maxBackoff)
        time.Sleep(backoff)
        return retry(batch, attempt+1)
    }
    
    // Update health status and metrics
    consumer.errorsCount.Add(1)
    consumer.lastError.Store(&err)
    consumer.healthy.Store(false)
    
    return err
}
```

#### Error Monitoring and Alerts

Monitor these error patterns:

- High `ErrorsCount` indicating persistent failures
- Specific error types in `LastError` field
- Consumer `Healthy` status flipping frequently
- Export timeout increases indicating collector issues

### Metrics Collection Rate

Configure collection intervals:

```bash
--metrics-publish-interval 30s  # Default: 30s
```

### Debug Logging

Enable debug logging for troubleshooting:

```bash
--zap-log-level debug --enable-otel
```

Sample debug output:

```
INFO    otel-consumer   Starting OpenTelemetry consumer
DEBUG   otel-consumer   Processing metrics event    {"metric_type": "cpu"}
DEBUG   otel-consumer   Transformed to OTel format  {"instruments": 4}
```

## Troubleshooting

### Connection Issues

**Problem**: Cannot connect to collector

```bash
# Test connectivity
curl -v http://localhost:4317

# Check TLS settings
--otel-insecure  # For HTTP endpoints
```

**Problem**: Certificate errors

```bash
# Verify collector certificate
openssl s_client -connect collector:4317 -servername collector
```

### Performance Issues

**Problem**: High memory usage

```bash
# Reduce buffer size
export METRICS_BUS_BUFFER_SIZE=100

# Increase publish interval  
--metrics-publish-interval 60s
```

**Problem**: Export timeouts

```bash
# Increase timeout
--otel-timeout 60s

# Check collector performance
curl http://collector:8888/metrics
```

### Data Issues

**Problem**: Missing metrics

```bash
# Enable debug logging
--zap-log-level debug

# Check consumer status
curl http://localhost:8081/healthz
```

**Problem**: Incorrect labels

Check semantic conventions mapping in transformer logic.

## Best Practices

### Resource Management

- Set appropriate buffer sizes for your workload
- Monitor consumer health via `/healthz` endpoint
- Use compression to reduce network usage

### Security

- Always use TLS in production
- Implement proper authentication/authorization
- Regularly rotate certificates and tokens

### Observability

- Monitor the metrics pipeline itself
- Set up alerts for consumer failures
- Track export success rates

## Extensible Architecture

The OpenTelemetry integration is part of a broader extensible metrics pipeline. While OpenTelemetry provides standardized export capabilities, the architecture supports multiple concurrent consumers:

### Current Implementation

- **OpenTelemetry Consumer**: OTLP gRPC export with semantic conventions

### Future Extensions

- **Prometheus Consumer**: Direct remote write without OpenTelemetry Collector overhead  
- **Custom HTTP Consumer**: Integration with proprietary monitoring systems
- **Message Queue Consumer**: Export to Kafka, RabbitMQ, or other message brokers

The event-driven pipeline allows multiple consumers to operate simultaneously, enabling hybrid observability strategies where different metrics can be exported to different backends based on organizational needs.

## Related Documentation

- [Metrics Pipeline Architecture](Metrics-Pipeline-Architecture.md)
- [Configuration Guide](Configuration-Guide.md)
- [Performance Collectors](Performance-Collectors.md)
- [Troubleshooting](Troubleshooting.md)
