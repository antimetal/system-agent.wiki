# OpenTelemetry Integration

## Overview

The System Agent includes comprehensive OpenTelemetry (OTEL) integration for exporting both performance metrics and system logs to any OTLP-compatible receiver. This feature enables seamless integration with modern observability stacks including Grafana, Datadog, New Relic, and custom OpenTelemetry Collectors.

The OTEL integration transforms all performance collector metrics (CPU, memory, disk, network, process, etc.) into the OpenTelemetry format and exports them via gRPC to configured endpoints. Additionally, it implements a sophisticated dual-export strategy for kernel messages, simultaneously transforming them into both metrics (for counting and alerting) and logs (for full message content and debugging). This dual approach provides both aggregated metrics for monitoring and detailed log records for troubleshooting. The implementation uses a high-performance ring buffer architecture with automatic oldest-event dropping to ensure the agent remains responsive under high metric and log volumes.

## Architecture

### MetricsRouter Pattern

The System Agent uses a **MetricsRouter** that implements a direct method call pattern for efficient metric distribution:

<!-- Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/router.go#L29-L36 -->
```go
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

### OTEL Consumer Implementation

The OTEL consumer manages the complete lifecycle of metric export:

<!-- Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/consumer.go#L40-L63 -->
```go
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

<!-- Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/buffer.go#L16-L24 -->
```go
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

### Metric and Log Transformation Pipeline

The transformer converts performance metrics and kernel messages to OpenTelemetry format:

1. **Performance Collectors** → Generate native metric types and kernel messages
2. **MetricsRouter** → Distributes to all registered consumers
3. **OTEL Consumer** → Buffers events in ring buffer
4. **Dual Transformation** → Parallel processing of kernel messages:
   - **MetricTransformer**: Converts all metrics including kernel message counts to OTEL metrics format
   - **LogTransformer**: Converts kernel messages to OTEL log records with full content
5. **Unified Export** → Both metrics and logs sent to the same configured OTLP endpoint

#### LogTransformer Implementation

The LogTransformer is a dedicated component that processes kernel messages from the Kernel Collector for log export:

- **Input**: `KernelMessage` structs from the kernel collector via MetricEvent wrapper
- **Processing**:
  - Maps kernel severity levels (0-7) to OTEL severity numbers (1-24)
  - Preserves original timestamp from kernel message
  - Extracts and structures all kernel metadata
- **Output**: OTEL log records with:
  - Full message text as log body
  - Severity level properly mapped to OTEL standards
  - All kernel fields as structured attributes
- **Attributes Preserved**:
  - `kernel.facility`: Kernel facility code
  - `kernel.severity`: Original kernel severity level (0-7)
  - `kernel.sequence`: Message sequence number
  - `kernel.subsystem`: Kernel subsystem that generated the message
  - `kernel.device`: Device identifier if applicable
  - `source`: Always set to "kernel" for identification

## Configuration

The System Agent uses standard OpenTelemetry environment variables for configuration, following the [OpenTelemetry Protocol Exporter specification](https://opentelemetry.io/docs/specs/otel/protocol/exporter/).

### Environment Variables

**Important**: Both metrics and logs share the same endpoint configuration. The OTEL consumer uses a unified exporter that sends both data types to the same OTLP receiver.

| Variable | Description | Default | Example |
|----------|-------------|---------|---------|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OTLP receiver endpoint | `localhost:4317` | `otel-collector.monitoring:4317` |
| `OTEL_EXPORTER_OTLP_HEADERS` | Authentication headers (comma-separated key=value) | - | `api-key=secret,tenant=prod` |
| `OTEL_EXPORTER_OTLP_INSECURE` | Disable TLS verification | `false` | `true` |
| `OTEL_EXPORTER_OTLP_COMPRESSION` | Enable compression | `gzip` | `gzip` or `none` |
| `OTEL_EXPORTER_OTLP_TIMEOUT` | Export timeout | `30s` | `10s` |
| `OTEL_SERVICE_NAME` | Service identifier in telemetry | `antimetal-agent` | `system-agent-prod` |
| `OTEL_SERVICE_VERSION` | Version string for telemetry | (from build) | `v2.1.0` |
| `OTEL_EXPORTER_METRICS_MAX_QUEUE_SIZE` | Max events in ring buffer before dropping oldest | `1000` | `2000` |
| `OTEL_EXPORTER_METRICS_EXPORT_BATCH_SIZE` | Events to accumulate before export | `500` | `250` |

**Notes**:

- The metrics-specific variants (e.g., `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`) take precedence over the generic variants if both are set.
- The `telemetry.distro.name` attribute is automatically set to `"antimetal-agent"` and cannot be overridden. This follows OpenTelemetry semantic conventions for identifying the telemetry distribution.

### Command-Line Flags

The OTEL integration is controlled by a single feature flag:

```bash
--enable-otel    # Enable OpenTelemetry metrics export (default: false)
```

All other configuration is via environment variables, following OpenTelemetry best practices.

### Internal Configuration

The consumer has the following internal settings with sensible defaults:

<!-- Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/config.go#L110-L112 -->
```go
BatchTimeout:    10 * time.Second  // Maximum time between exports
ExportBatchSize: 500               // Events to accumulate before export  
MaxQueueSize:    1000              // Ring buffer capacity
```

**Memory Usage Optimization**:

- The default `MaxQueueSize` is set to 1000 events (reduced from an earlier 10000 to achieve ~90% memory reduction)
- With average event size of ~500 bytes, the buffer uses ~0.5MB per agent
- In a 100-node cluster, this optimization saves ~450MB of total memory compared to the previous default
- The ring buffer automatically drops oldest events when full, ensuring bounded memory usage
- Buffer size can be tuned via `OTEL_EXPORTER_METRICS_MAX_QUEUE_SIZE` environment variable

**Buffer Monitoring**:
The consumer tracks buffer statistics using simple atomic operations:

- `buffer_high_water`: Maximum buffer usage observed (tracked via atomic store, no CAS loop needed)
- `buffer_overflows`: Count of events dropped due to full buffer
- `buffer_usage`: Current buffer utilization percentage

These metrics help operators tune buffer size based on actual workload patterns.

## Deployment

### Deploying with OpenTelemetry Collector

The System Agent can be deployed alongside an OpenTelemetry Collector for advanced processing and routing:

#### 1. Deploy the OpenTelemetry Collector

<!-- Source: https://github.com/antimetal/system-agent/blob/e663177d4dc7424b17a4d9a2c46f29a20d68c4cc/config/opentelemetry/collector.yaml -->
```yaml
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

<!-- Source: https://github.com/antimetal/system-agent/blob/e663177d4dc7424b17a4d9a2c46f29a20d68c4cc/config/opentelemetry/collector_configmap.yaml -->
```yaml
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

### Resource Attributes

All metrics and logs exported by the System Agent include standard OpenTelemetry resource attributes to identify their source:

#### Standard Resource Attributes

| Attribute | Description | Example |
|-----------|-------------|---------|
| `telemetry.distro.name` | Identifies metrics from the Antimetal Agent | `antimetal-agent` |
| `service.name` | Service identifier (configurable) | `antimetal-agent` or custom |
| `service.version` | Agent version from build | `v2.1.0` |
| `host.name` | Kubernetes node name | `node-1` |
| `k8s.cluster.name` | Kubernetes cluster name | `production-cluster` |

**Important**: The `telemetry.distro.name="antimetal-agent"` attribute follows [OpenTelemetry semantic conventions](https://opentelemetry.io/docs/specs/semconv/resource/telemetry/) for identifying telemetry distributions. This makes it easy to filter and identify metrics from the Antimetal Agent in downstream systems:

```promql
# Example: Query only Antimetal Agent metrics in Prometheus
{telemetry_distro_name="antimetal-agent"}
```

### Exported Metrics and Logs

The System Agent exports all performance collector metrics in OpenTelemetry format, with special dual-export support for kernel messages:

| Collector | Metrics | Logs | Export Frequency |
|-----------|---------|------|------------------|
| **CPU** | Usage %, load averages, per-core stats | - | Continuous |
| **Memory** | Used, free, cached, swap usage | - | Continuous |
| **Disk** | IOPS, throughput, latency, usage | - | Continuous |
| **Network** | Bytes/packets in/out, errors, drops | - | Continuous |
| **Process** | CPU, memory, I/O per process | - | Continuous |
| **NUMA** | Node memory, CPU affinity | - | One-shot |
| **Kernel** | Message counts by severity | Full kernel messages with all fields | Continuous |
| **Hardware** | Topology, device info | - | One-shot |

### Kernel Messages Dual Export

The System Agent implements a sophisticated dual-export strategy for kernel messages, where the OTEL consumer processes kernel collector data through two parallel transformation pipelines:

#### 1. Metrics Export (via MetricTransformer)

Kernel messages are exported as **counters** for monitoring and alerting:

- **Metric Name**: `kernel.messages.count`
- **Attributes**: severity level, subsystem, device
- **Use Cases**: Alert on error rates, track warning trends, monitor subsystem health
- **Aggregation**: Count of messages by severity for trend analysis
- **Value**: Incremental counter for each message occurrence

#### 2. Logs Export (via LogTransformer)

Kernel messages are simultaneously exported as **OpenTelemetry logs** for detailed analysis:

- **Log Records**: Full message content with all metadata
- **Severity Mapping**: Kernel levels (0-7) mapped to OTEL severity (1-24)
- **Structured Attributes**: All kernel fields preserved (timestamp, facility, sequence, subsystem, device)
- **Use Cases**: Root cause analysis, debugging, correlation with application logs, audit trails
- **Content**: Complete kernel message text preserved in log body
- **Timestamp**: Original kernel message timestamp preserved for accurate correlation

#### Implementation Details

**Separation of Concerns**:

- The Kernel Collector is completely decoupled from export strategies
- It simply collects kernel messages and publishes them to the metrics router
- The OTEL consumer is solely responsible for the dual transformation

**Unified Configuration**:

- Both metrics and logs use the same OTLP endpoint (configured via `OTEL_EXPORTER_OTLP_ENDPOINT`)
- No separate configuration needed for logs vs metrics
- The OTEL exporter handles both data types in a single connection

**Processing Flow**:

1. Kernel Collector reads from `/dev/kmsg` and creates `KernelMessage` structs
2. Messages are wrapped in `MetricEvent` and sent to MetricsRouter
3. OTEL Consumer receives events and processes them through both transformers
4. MetricTransformer creates counter metrics for aggregation
5. LogTransformer creates detailed log records with full content
6. Both outputs are sent to the same OTLP receiver

#### Severity Mapping

Kernel severity levels are mapped to OpenTelemetry severity numbers:

| Kernel Level | Kernel Name | OTEL Severity | OTEL Name |
|--------------|-------------|---------------|-----------|
| 0 | KERN_EMERG | 21 | FATAL3 |
| 1 | KERN_ALERT | 19 | ERROR3 |
| 2 | KERN_CRIT | 17 | ERROR |
| 3 | KERN_ERR | 13 | ERROR |
| 4 | KERN_WARNING | 9 | WARN |
| 5 | KERN_NOTICE | 10 | INFO2 |
| 6 | KERN_INFO | 9 | INFO |
| 7 | KERN_DEBUG | 5 | DEBUG |

### OTLP Protocol Details

- **Protocol**: gRPC (OTLP/gRPC)
- **Port**: 4317 (standard OTLP gRPC port)
- **Compression**: GZIP by default
- **Timeout**: 30 seconds per export batch
- **Retry**: Exponential backoff with jitter

### Batching and Buffering

The consumer implements intelligent batching to optimize network usage:

<!-- Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/internal/metrics/consumers/otel/config.go#L110-L112 -->
```go
ExportBatchSize: 500    // Trigger export after 500 metrics
BatchTimeout: 10s       // Force export after 10 seconds
MaxQueueSize: 1000      // Ring buffer capacity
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

### Dual Export Example

When the Kernel Collector captures a message, the OTEL consumer processes it through both transformation pipelines:

**Original Kernel Message** (from `/dev/kmsg`):

```
3,12345,5678901234,-;EXT4-fs (sda1): mounted filesystem with ordered data mode
```

**Transformation 1: Exported as OTEL Metric** (via MetricTransformer):

```json
{
  "name": "kernel.messages.count",
  "value": 1,
  "unit": "",
  "attributes": {
    "severity": "error",
    "severity_number": "3",
    "subsystem": "ext4",
    "device": "sda1"
  },
  "resource": {
    "telemetry.distro.name": "antimetal-agent",
    "service.name": "antimetal-agent",
    "service.version": "v2.1.0",
    "host.name": "node-1"
  },
  "timestamp": "2024-01-15T10:30:45.123456Z"
}
```

**Transformation 2: Exported as OTEL Log** (via LogTransformer):

```json
{
  "timestamp": "2024-01-15T10:30:45.123456Z",
  "observed_timestamp": "2024-01-15T10:30:45.234567Z",
  "severity_number": 13,
  "severity_text": "ERROR",
  "body": "EXT4-fs (sda1): mounted filesystem with ordered data mode",
  "attributes": {
    "kernel.facility": 0,
    "kernel.severity": 3,
    "kernel.sequence": 12345,
    "kernel.subsystem": "ext4",
    "kernel.device": "sda1",
    "source": "kernel"
  },
  "resource": {
    "telemetry.distro.name": "antimetal-agent",
    "service.name": "antimetal-agent",
    "service.version": "v2.1.0",
    "host.name": "node-1"
  }
}
```

**Key Points**:

- Both transformations happen in parallel from the same source event
- The metric provides aggregated counts for alerting
- The log provides full details for investigation
- Both are sent to the same OTLP endpoint
- No additional configuration required for dual export

## Development and Debugging

### Debug Consumer

Enable the debug consumer for local development to see metrics and logs in JSON format:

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

#### Filtering Antimetal Agent Metrics

Once metrics are exported to your observability platform, you can filter specifically for Antimetal Agent metrics using the `telemetry.distro.name` resource attribute:

**Prometheus/PromQL**:

```promql
# Find all Antimetal Agent metrics
{telemetry_distro_name="antimetal-agent"}

# CPU metrics from Antimetal Agent only
cpu_percent{telemetry_distro_name="antimetal-agent"}
```

**Grafana**:

```promql
# Add to dashboard variable for filtering
label_values(telemetry_distro_name)
```

**Datadog**:

```
# In metric explorer
telemetry.distro.name:antimetal-agent
```

**New Relic**:

```sql
# In NRQL
SELECT * FROM Metric WHERE telemetry.distro.name = 'antimetal-agent'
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

- **Memory**: ~0.5MB for ring buffer (1K events × ~500 bytes per event)
- **CPU**: <1% for transformation and export
- **Network**: ~100KB/s at 500 metrics/batch every 10s

### Optimization Tips

1. **Adjust batch size** based on metric volume:

   ```bash
   # High volume environments
   OTEL_EXPORTER_OTLP_BATCH_SIZE=1000
   ```

2. **Tune buffer size** for burst handling:

   ```bash
   # Environment variable to increase buffer size
   OTEL_EXPORTER_METRICS_MAX_QUEUE_SIZE=5000  # Handle larger bursts
   ```

3. **Enable compression** for bandwidth savings:

   ```bash
   OTEL_EXPORTER_OTLP_COMPRESSION=gzip
   ```

4. **Reduce export frequency** for lower priority metrics:

   ```go
   BatchTimeout: 30 * time.Second  // Less frequent exports
   ```
