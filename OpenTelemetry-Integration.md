# OpenTelemetry Integration

## Overview

The System Agent includes comprehensive OpenTelemetry (OTEL) integration for exporting performance metrics to any OTLP-compatible receiver. This feature enables seamless integration with modern observability stacks including Grafana, Datadog, New Relic, and custom OpenTelemetry Collectors.

The OTEL integration transforms all performance collector metrics (CPU, memory, disk, network, process, etc.) into the OpenTelemetry format and exports them via gRPC to configured endpoints. The implementation uses a high-performance ring buffer architecture with automatic oldest-event dropping to ensure the agent remains responsive under high metric volumes.

## Architecture

### MetricsRouter Pattern

The System Agent uses a **MetricsRouter** (formerly MetricsBus) that implements a direct method call pattern for efficient metric distribution:

```go
// Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/router.go#L29-L36
type MetricsRouter struct {
    logger    logr.Logger
    mu        sync.RWMutex
    consumers map[string]Consumer
    closed    bool
}
```

Key architectural decisions:
- **Direct method calls** instead of channels for lower latency
- **Non-blocking HandleEvent()** pattern prevents slow consumers from affecting the system
- **No leader election required** - metrics collection runs on all nodes

### OTEL Consumer Implementation

The OTEL consumer manages the complete lifecycle of metric export:

```go
// Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/consumer.go#L40-L63
type Consumer struct {
    config Config
    logger logr.Logger
    
    // OpenTelemetry components
    exporter    metricSDK.Exporter
    provider    *metricSDK.MeterProvider
    meter       metric.Meter
    transformer *Transformer
    
    // Ring buffer for metrics
    buffer *MetricsBuffer
    
    // Runtime state
    wg        sync.WaitGroup
    healthy   atomic.Bool
    lastError atomic.Pointer[error]
}
```

### Ring Buffer Architecture

The consumer uses a thread-safe ring buffer that automatically overwrites oldest events when capacity is reached:

```go
// Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/buffer.go#L16-L24
type MetricsBuffer struct {
    rb *ringbuffer.RingBuffer[metrics.MetricEvent]
    mu sync.Mutex
    
    notifyThreshold int        // Trigger export when this many events accumulate
    notify          chan struct{}
}
```

Benefits of the ring buffer approach:
- **O(1) push operations** - constant time regardless of buffer size
- **Natural drop-oldest semantics** - no complex drop policy configuration needed
- **Memory bounded** - prevents unbounded growth under load
- **Lock-free reads** via batch draining

### Metric Transformation Pipeline

The transformer converts performance metrics to OpenTelemetry format:

1. **Performance Collectors** → Generate native metric types
2. **MetricsRouter** → Distributes to all registered consumers
3. **OTEL Consumer** → Buffers events in ring buffer
4. **Transformer** → Converts to OTEL data points
5. **OTLP Exporter** → Sends to configured endpoint

## Configuration

The System Agent uses standard OpenTelemetry environment variables for configuration, following the [OpenTelemetry Protocol Exporter specification](https://opentelemetry.io/docs/specs/otel/protocol/exporter/).

### Environment Variables

| Variable | Description | Default | Example |
|----------|-------------|---------|---------|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP receiver endpoint | `localhost:4317` | `otel-collector.monitoring:4317` |
| `OTEL_EXPORTER_OTLP_HEADERS` | Authentication headers (comma-separated key=value) | - | `api-key=secret,tenant=prod` |
| `OTEL_EXPORTER_OTLP_INSECURE` | Disable TLS verification | `false` | `true` |
| `OTEL_EXPORTER_OTLP_COMPRESSION` | Enable compression | `gzip` | `gzip` or `none` |
| `OTEL_EXPORTER_OTLP_TIMEOUT` | Export timeout | `30s` | `10s` |
| `OTEL_SERVICE_NAME` | Service identifier in telemetry | `antimetal-agent` | `system-agent-prod` |
| `OTEL_SERVICE_VERSION` | Version string for telemetry | (from build) | `v2.1.0` |

**Note**: The metrics-specific variants (e.g., `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`) take precedence over the generic variants if both are set.

### Command-Line Flags

The OTEL integration is controlled by a single feature flag:

```bash
--enable-otel    # Enable OpenTelemetry metrics export (default: false)
```

All other configuration is via environment variables, following OpenTelemetry best practices.

### Internal Configuration

The consumer has the following internal settings with sensible defaults:

```go
// Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/config.go#L91-L114
BatchTimeout:    10 * time.Second  // Maximum time between exports
ExportBatchSize: 500               // Events to accumulate before export
MaxQueueSize:    10000             // Ring buffer capacity
```

## Deployment

### Deploying with OpenTelemetry Collector

The System Agent can be deployed alongside an OpenTelemetry Collector for advanced processing and routing:

#### 1. Deploy the OpenTelemetry Collector

```yaml
# Source: https://github.com/antimetal/system-agent/blob/e663177d4dc7424b17a4d9a2c46f29a20d68c4cc/config/opentelemetry/collector.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: collector
  namespace: opentelemetry
spec:
  replicas: 1
  template:
    spec:
      containers:
      - name: collector
        image: otel/opentelemetry-collector:latest
        command:
          - "/otelcol"
          - "--config=/conf/collector-config.yaml"
        ports:
        - containerPort: 4317  # OTLP gRPC
        - containerPort: 4318  # OTLP HTTP
        - containerPort: 8888  # Metrics endpoint
```

#### 2. Configure the Collector

```yaml
# Source: https://github.com/antimetal/system-agent/blob/e663177d4dc7424b17a4d9a2c46f29a20d68c4cc/config/opentelemetry/collector_configmap.yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: ${env:MY_POD_IP}:4317
      http:
        endpoint: ${env:MY_POD_IP}:4318

processors:
  memory_limiter:
    limit_mib: 1500          # 80% of max memory
    spike_limit_mib: 512     # 25% of limit
    check_interval: 5s

exporters:
  # Configure your actual exporters here
  prometheusremotewrite:
    endpoint: "http://prometheus:9090/api/v1/write"
  
service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [memory_limiter]
      exporters: [prometheusremotewrite]
```

#### 3. Configure System Agent

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: system-agent
spec:
  template:
    spec:
      containers:
      - name: agent
        image: antimetal/system-agent:latest
        args:
        - --enable-otel
        env:
        - name: OTEL_EXPORTER_OTLP_ENDPOINT
          value: "collector.opentelemetry:4317"
        - name: OTEL_EXPORTER_OTLP_INSECURE
          value: "true"  # Within cluster communication
        - name: OTEL_SERVICE_NAME
          value: "system-agent"
```

### Integration with Monitoring Stacks

#### Grafana Cloud

```yaml
env:
- name: OTEL_EXPORTER_OTLP_ENDPOINT
  value: "otlp-gateway-prod-us-central-0.grafana.net:443"
- name: OTEL_EXPORTER_OTLP_HEADERS
  value: "Authorization=Bearer <your-api-key>"
```

#### Datadog

```yaml
env:
- name: OTEL_EXPORTER_OTLP_ENDPOINT
  value: "ingest.datadoghq.com:443"
- name: OTEL_EXPORTER_OTLP_HEADERS
  value: "DD-API-KEY=<your-api-key>"
```

#### New Relic

```yaml
env:
- name: OTEL_EXPORTER_OTLP_ENDPOINT
  value: "otlp.nr-data.net:4317"
- name: OTEL_EXPORTER_OTLP_HEADERS
  value: "api-key=<your-license-key>"
```

## Metrics Export

### Exported Metrics

The System Agent exports all performance collector metrics in OpenTelemetry format:

| Collector | Metrics | Export Frequency |
|-----------|---------|------------------|
| **CPU** | Usage %, load averages, per-core stats | Continuous |
| **Memory** | Used, free, cached, swap usage | Continuous |
| **Disk** | IOPS, throughput, latency, usage | Continuous |
| **Network** | Bytes/packets in/out, errors, drops | Continuous |
| **Process** | CPU, memory, I/O per process | Continuous |
| **NUMA** | Node memory, CPU affinity | One-shot |
| **Kernel** | Version, config, capabilities | One-shot |
| **Hardware** | Topology, device info | One-shot |

### OTLP Protocol Details

- **Protocol**: gRPC (OTLP/gRPC)
- **Port**: 4317 (standard OTLP gRPC port)
- **Compression**: GZIP by default
- **Timeout**: 30 seconds per export batch
- **Retry**: Exponential backoff with jitter

### Batching and Buffering

The consumer implements intelligent batching to optimize network usage:

```go
// Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/config.go#L110-L112
ExportBatchSize: 500    // Trigger export after 500 metrics
BatchTimeout: 10s       // Force export after 10 seconds
MaxQueueSize: 10000    // Ring buffer capacity
```

**Batching behavior**:
1. Metrics accumulate in the ring buffer
2. Export triggers when `ExportBatchSize` is reached OR `BatchTimeout` expires
3. If buffer fills, oldest metrics are dropped automatically
4. Export notification uses threshold to reduce context switches

### Drop Policy

The ring buffer implements automatic **drop-oldest** semantics:
- When buffer reaches capacity, new events overwrite the oldest
- No configuration needed - this is the natural ring buffer behavior
- Ensures bounded memory usage under load
- Preserves most recent metrics which are typically most valuable

## Development and Debugging

### Debug Consumer

Enable the debug consumer for local development to see metrics in JSON format:

```go
// In main.go or your configuration
debugConfig := debug.DefaultConfig()
debugConfig.LogLevel = "debug"
debugConfig.OutputFormat = debug.OutputFormatJSON
debugConfig.MaxLogSize = 1000  // Truncate large events

debugConsumer, _ := debug.NewConsumer(debugConfig, logger)
router.RegisterConsumer(debugConsumer)
```

Output example:
```json
{
  "timestamp": "2024-09-08T10:30:45Z",
  "metric_type": "cpu",
  "source": "cpu_collector",
  "data": {
    "cpu_percent": 45.2,
    "load_average_1m": 2.1,
    "load_average_5m": 1.8,
    "cores": [
      {"core": 0, "usage": 52.1},
      {"core": 1, "usage": 38.3}
    ]
  }
}
```

### Troubleshooting

#### Connection Issues

Check OTEL consumer logs:
```bash
kubectl logs -l app=system-agent | grep otel-consumer
```

Common issues:
- **Connection refused**: Verify endpoint is correct and reachable
- **TLS handshake error**: Set `OTEL_EXPORTER_OTLP_INSECURE=true` for non-TLS
- **Authentication failed**: Check `OTEL_EXPORTER_OTLP_HEADERS` format

#### Performance Monitoring

Monitor the consumer's internal metrics:
```bash
# Check buffer usage
kubectl exec system-agent -- curl localhost:8080/metrics | grep otel_buffer

# Check export success rate  
kubectl exec system-agent -- curl localhost:8080/metrics | grep otel_export
```

#### Testing Export

Use the OTEL CLI for testing:
```bash
# Send test metric to your endpoint
otel-cli metrics gauge \
  --endpoint localhost:4317 \
  --insecure \
  --name test.metric \
  --value 42
```

### Custom Consumer Implementation

To implement a custom metrics consumer:

```go
type CustomConsumer struct {
    // Your fields
}

func (c *CustomConsumer) Name() string {
    return "custom"
}

func (c *CustomConsumer) HandleEvent(event metrics.MetricEvent) error {
    // Process event - must be non-blocking!
    select {
    case c.buffer <- event:
        return nil
    default:
        return ErrBufferFull
    }
}

func (c *CustomConsumer) Start(ctx context.Context) error {
    // Start processing goroutine
    go c.processEvents(ctx)
    <-ctx.Done()
    return nil
}

// Register with router
router.RegisterConsumer(customConsumer)
```

## Performance Considerations

### Resource Usage

Typical resource consumption with default settings:
- **Memory**: ~50MB for ring buffer (10K events × ~5KB per event)
- **CPU**: <1% for transformation and export
- **Network**: ~100KB/s at 500 metrics/batch every 10s

### Optimization Tips

1. **Adjust batch size** based on metric volume:
   ```bash
   # High volume environments
   OTEL_EXPORTER_OTLP_BATCH_SIZE=1000
   ```

2. **Tune buffer size** for burst handling:
   ```go
   MaxQueueSize: 20000  // Handle larger bursts
   ```

3. **Enable compression** for bandwidth savings:
   ```bash
   OTEL_EXPORTER_OTLP_COMPRESSION=gzip
   ```

4. **Reduce export frequency** for lower priority metrics:
   ```go
   BatchTimeout: 30 * time.Second  // Less frequent exports
   ```

## Migration from Previous Versions

### Breaking Changes

The metrics pipeline was significantly refactored in v2.0.0:

**Old (channel-based)**:
```go
func (c *Consumer) Start(events <-chan MetricEvent) error {
    for event := range events {
        c.process(event)
    }
}
```

**New (direct method call)**:
```go
func (c *Consumer) HandleEvent(event MetricEvent) error {
    return c.buffer.Push(event)  // Non-blocking
}

func (c *Consumer) Start(ctx context.Context) error {
    go c.processEvents(ctx)
    <-ctx.Done()
    return nil
}
```

### Configuration Migration

**Old (command-line flags)**:
```bash
--otel-endpoint=localhost:4317
--otel-insecure=true
--otel-headers="key=value"
```

**New (environment variables)**:
```bash
export OTEL_EXPORTER_OTLP_ENDPOINT=localhost:4317
export OTEL_EXPORTER_OTLP_INSECURE=true
export OTEL_EXPORTER_OTLP_HEADERS="key=value"
./system-agent --enable-otel
```

## Next Steps

- [Performance Collectors](Performance-Collectors) - Details on available metrics
- [Configuration Reference](Configuration) - Complete configuration options
- [Hardware Graph](Hardware-Graph) - Infrastructure topology metrics
- [Architecture Overview](Architecture-Overview) - System Agent architecture
- [Deployment Guide](Deployment-Guide) - Production deployment patterns