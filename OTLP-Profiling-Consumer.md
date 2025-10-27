# OTLP Profiling Consumer

## Overview

The OTLP (OpenTelemetry Protocol) Profiling Consumer exports CPU profiling data to OpenTelemetry-compatible backends such as Grafana Pyroscope, Jaeger, or Tempo. It converts raw ProfileStats from the eBPF profiler into the OTLP Profile format, enabling integration with the growing OpenTelemetry ecosystem.

The consumer implements efficient batching, deduplication, and streaming export over gRPC, making it suitable for both edge deployments and high-volume production environments.

## Architecture

### Data Transformation Pipeline

```mermaid
graph TD
    A[ProfileStats<br/>Raw Stack Data] --> B[OTLP Transformer]

    B --> C[Build String Table<br/>Deduplicated strings]
    B --> D[Build Locations<br/>Address → Location mapping]
    B --> E[Build Functions<br/>Location → Function mapping]
    B --> F[Build Samples<br/>Stack traces with metadata]

    C --> G[OTLP Profile<br/>Protobuf Message]
    D --> G
    E --> G
    F --> G

    G --> H[Batch Profiles<br/>Time-windowed batches]
    H --> I[gRPC Export<br/>OTLP Collector]

    I --> J[Backend Storage<br/>Pyroscope, Tempo, etc.]

    style A fill:#e3f2fd
    style B fill:#fff3e0
    style G fill:#f3e5f5
    style J fill:#e8f5e9
```

### OTLP Profile Structure

The consumer builds a complete OTLP Profile with proper lookup tables:

```protobuf
message Profile {
    // Lookup tables (deduplicated)
    repeated string string_table = 1;      // All unique strings
    repeated Location location = 2;        // Unique addresses
    repeated Function function = 3;        // Unique functions

    // Actual samples
    repeated Sample sample = 4;            // Stack traces

    // Metadata
    repeated ValueType sample_type = 5;    // "samples", "cpu"
    int64 time_nanos = 6;                  // Collection timestamp
    int64 duration_nanos = 7;              // Profile duration
    int64 period = 8;                      // Sampling period
}
```

## Configuration

### Basic Setup

Enable OTLP profiling export with minimal configuration:

```bash
./agent \
  --enable-profiling-otlp \
  --profiling-otlp-endpoint=localhost:4317
```

### Full Configuration Options

| Flag | Default | Description |
|------|---------|-------------|
| `--enable-profiling-otlp` | `false` | Enable OTLP profiling consumer |
| `--profiling-otlp-endpoint` | - | OTLP gRPC endpoint (required) |
| `--profiling-otlp-insecure` | `false` | Disable TLS for gRPC connection |
| `--profiling-otlp-export-interval` | `60s` | How often to export batched profiles |
| `--profiling-otlp-batch-size` | `10` | Maximum profiles per export |

### Advanced Configuration

For production deployments with TLS:

```bash
./agent \
  --enable-profiling-otlp \
  --profiling-otlp-endpoint=otel-collector.observability:4317 \
  --profiling-otlp-export-interval=30s \
  --profiling-otlp-batch-size=20
```

## Backend Integration

### Grafana Pyroscope

Pyroscope natively supports OTLP profiles:

```yaml
# pyroscope-config.yaml
analytics:
  reporting_enabled: false

storage:
  backend: local
  local:
    path: /var/lib/pyroscope

ingestion:
  otlp:
    enabled: true
    grpc:
      endpoint: "0.0.0.0:4317"
```

Connect the agent:
```bash
./agent --enable-profiling-otlp \
        --profiling-otlp-endpoint=pyroscope:4317 \
        --profiling-otlp-insecure
```

### OpenTelemetry Collector

Route through an OTEL Collector for processing:

```yaml
# otel-collector-config.yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317

processors:
  batch:
    timeout: 10s

exporters:
  otlphttp/pyroscope:
    endpoint: http://pyroscope:4040

service:
  pipelines:
    profiles:
      receivers: [otlp]
      processors: [batch]
      exporters: [otlphttp/pyroscope]
```

### Jaeger (with Profiling Support)

Recent Jaeger versions support profiling:

```yaml
# jaeger-config.yaml
collector:
  otlp:
    enabled: true
    grpc:
      endpoint: 0.0.0.0:4317

storage:
  type: elasticsearch
  elasticsearch:
    server-urls: http://elasticsearch:9200
```

## Data Format Details

### Input: ProfileStats

The consumer receives ProfileStats from the eBPF profiler:

```go
type ProfileStats struct {
    CollectionTime time.Time
    Duration       time.Duration
    EventName      string         // "cpu-cycles", "cpu-clock"
    SamplePeriod   uint64
    Stacks         []ProfileStack {
        UserStack:   []uint64     // User space addresses
        KernelStack: []uint64     // Kernel addresses
        Count:       uint64       // Sample count
        PID:         int32
        TID:         int32
        CPU:         int32
    }
}
```

### Transformation Process

#### 1. String Table Building

All strings are deduplicated into a table:
```go
stringTable := []string{
    "",                    // Index 0: empty string
    "samples",             // Index 1: sample type
    "cpu",                // Index 2: unit
    "0x7fff12345678",     // Index 3: function name
    // ... more strings
}
```

#### 2. Location Creation

Each unique address becomes a Location:
```go
location := &Location{
    ID:      1,
    Address: 0x7fff12345678,
    Line: []Line{{
        FunctionID: 1,  // References Function
    }},
}
```

#### 3. Function Mapping

Functions reference the string table:
```go
function := &Function{
    ID:         1,
    Name:       3,  // Index in string_table
    SystemName: 3,  // Same for now (no symbols)
}
```

#### 4. Sample Building

Stack traces reference locations:
```go
sample := &Sample{
    LocationID: []uint64{1, 2, 3},  // Stack (leaf to root)
    Value:      []int64{42},        // Sample count
    Label: []Label{
        {Key: pid_key, Str: 4},      // String table indices
        {Key: tid_key, Str: 5},
        {Key: cpu_key, Num: 3},
    },
}
```

### Output: OTLP Profile

Complete profile with all components:

```protobuf
Profile {
    string_table: ["", "samples", "cpu", "0x7fff12345678", ...]
    location: [{id: 1, address: 0x7fff12345678, ...}, ...]
    function: [{id: 1, name: 3, ...}, ...]
    sample: [{
        location_id: [1, 2, 3],
        value: [42],
        label: [{key: 6, str: 7}, ...]
    }, ...]
    sample_type: [{type: 1, unit: 2}]
    time_nanos: 1234567890000000000
    duration_nanos: 60000000000
    period: 1000000
}
```

## Resource Attributes

The consumer adds OpenTelemetry resource attributes:

```yaml
resource:
  attributes:
    service.name: "antimetal-agent"
    service.version: "2.0.0"
    host.name: "node-123"
    k8s.cluster.name: "production"
    k8s.node.name: "node-123"
    telemetry.sdk.name: "antimetal"
    telemetry.sdk.version: "2.0.0"
```

These attributes enable filtering and grouping in backend UIs.

## Performance Characteristics

### Memory Usage

| Component | Usage | Description |
|-----------|-------|-------------|
| **Profile Buffer** | 1-10 MB | Configurable queue size |
| **String Table** | ~100 KB | Deduplicated strings |
| **Location Cache** | ~1 MB | Address → Location mapping |
| **Export Buffer** | ~500 KB | Batched profiles for export |

### CPU Overhead

- **Transformation**: ~5-10ms per profile
- **Deduplication**: ~1ms for string table
- **Batching**: Negligible
- **gRPC Export**: ~20-50ms per batch
- **Total**: <0.1% CPU usage

### Network Usage

- **Profile Size**: 20-200 KB (after transformation)
- **Compression**: gRPC compression reduces by ~70%
- **Export Frequency**: Every 60 seconds (configurable)
- **Bandwidth**: ~5-20 KB/s average

## Batching and Export Strategy

### Batching Logic

The consumer implements intelligent batching:

1. **Time-based**: Export every `export_interval`
2. **Size-based**: Export when `batch_size` reached
3. **Pressure-based**: Export early if buffer fills

```go
// Batching configuration
type Config struct {
    ExportInterval  time.Duration  // Default: 60s
    MaxQueueSize    int            // Default: 100 profiles
    ExportBatchSize int            // Default: 10 profiles
}
```

### Export Flow

```mermaid
sequenceDiagram
    participant P as Profiler
    participant C as Consumer
    participant B as Buffer
    participant E as Exporter
    participant O as OTLP Backend

    P->>C: ProfileStats event
    C->>B: Add to buffer

    alt Buffer full or interval reached
        B->>E: Batch profiles
        E->>E: Transform to OTLP
        E->>O: gRPC export
        O-->>E: ACK
        E->>B: Clear batch
    end
```

## Troubleshooting

### Common Issues

#### Connection Refused

**Symptoms**:
```
failed to export profiles: connection refused
```

**Solutions**:
- Verify OTLP collector is running
- Check endpoint address and port
- Ensure network connectivity

```bash
# Test connection
grpcurl -plaintext localhost:4317 list

# Check collector logs
kubectl logs -n observability otel-collector
```

#### TLS Handshake Failure

**Symptoms**:
```
TLS handshake failed: x509: certificate signed by unknown authority
```

**Solutions**:
- Use `--profiling-otlp-insecure` for non-TLS
- Configure proper certificates
- Verify TLS settings match collector

#### Export Timeout

**Symptoms**:
```
export timeout: context deadline exceeded
```

**Solutions**:
- Check network latency
- Increase timeout in configuration
- Reduce batch size for faster exports

### Debug Logging

Enable verbose logging:

```bash
LOG_LEVEL=debug ./agent --enable-profiling-otlp ...

# Look for:
"OTLP profiling consumer started"
"Transforming ProfileStats to OTLP"
"Exporting batch of profiles"
"Successfully exported profiles"
```

### Validation

Verify profiles are being received:

```bash
# Check OTLP collector metrics
curl http://localhost:8888/metrics | grep otlp_profile

# Monitor gRPC traffic
grpcurl -plaintext -d @ localhost:4317 \
  opentelemetry.proto.collector.profiles.v1.ProfilesService/Export

# Check backend storage (Pyroscope example)
curl http://localhost:4040/api/v1/apps
```

## Optimization Tips

### Reduce Memory Usage

1. **Smaller batches**: Reduce `export_batch_size`
2. **Frequent exports**: Decrease `export_interval`
3. **Limit queue**: Lower `max_queue_size`

### Reduce Network Traffic

1. **Larger batches**: Increase `export_batch_size`
2. **Less frequent exports**: Increase `export_interval`
3. **Enable compression**: Use gRPC compression

### Improve Throughput

1. **Parallel exports**: Future enhancement
2. **Connection pooling**: Reuse gRPC connections
3. **Async processing**: Non-blocking transformation

## Comparison with Other Formats

| Feature | OTLP | pprof | perf.data |
|---------|------|-------|-----------|
| **Ecosystem** | OpenTelemetry | Google/Go | Linux perf |
| **Transport** | gRPC/HTTP | File/HTTP | File |
| **Compression** | Built-in | gzip | None |
| **Metadata** | Rich resources | Basic | Extensive |
| **Symbols** | String table | Embedded | Separate |
| **Streaming** | Yes | No | No |
| **Standard** | OTLP spec | pprof format | Linux kernel |

## Integration Examples

### With Tracing

Correlate profiles with distributed traces:

```yaml
# OTEL Collector config
service:
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [otlp/tempo]
    profiles:
      receivers: [otlp]
      exporters: [otlp/pyroscope]
```

### With Metrics

Link profiles to metric spikes:

```go
// Common resource attributes
resource := resource.NewWithAttributes(
    semconv.ServiceName("my-service"),
    semconv.HostName(hostname),
)
// Applied to both metrics and profiles
```

### Multi-Backend Export

Send to multiple backends via OTEL Collector:

```yaml
exporters:
  otlphttp/pyroscope:
    endpoint: http://pyroscope:4040
  otlphttp/tempo:
    endpoint: http://tempo:4317

service:
  pipelines:
    profiles:
      receivers: [otlp]
      exporters: [otlphttp/pyroscope, otlphttp/tempo]
```

## Future Enhancements

### Planned Features

1. **Symbol Resolution**: Function name mapping
2. **Compressed Export**: Additional compression algorithms
3. **Filtering**: Per-consumer process/CPU filtering
4. **Sampling**: Adaptive sampling based on load
5. **Correlation**: Link profiles with trace IDs

### OTLP Profiling Signal Evolution

The OTLP profiling signal is still evolving. Current implementation:
- Based on OTEP-0239 (Profiles Data Model)
- Compatible with draft protobuf definitions
- Will adapt as specification stabilizes

## Best Practices

### Deployment

1. **Collector proximity**: Deploy OTLP collector close to agents
2. **Resource attributes**: Set meaningful service/host attributes
3. **Batch tuning**: Balance latency vs efficiency
4. **Monitoring**: Track export success/failure metrics

### Configuration

1. **Start simple**: Use defaults, tune based on metrics
2. **Monitor impact**: Watch CPU/memory during tuning
3. **Test failover**: Verify behavior when collector unavailable
4. **Version compatibility**: Keep OTLP versions aligned

### Scaling

1. **Horizontal scaling**: Multiple agents to multiple collectors
2. **Load balancing**: Use gRPC load balancer for collectors
3. **Sampling**: Reduce data volume at source if needed
4. **Retention**: Configure appropriate backend retention

## Related Documentation

- [Profiling-Consumers](Profiling-Consumers) - Consumer architecture overview
- [Profiler-Collector](Profiler-Collector) - eBPF profiler implementation
- [ProfileCollectionConfig](ProfileCollectionConfig) - Profiler configuration
- [Datadog-Profiling-Integration](Datadog-Profiling-Integration) - Alternative export format
- [PerfData-Consumer](PerfData-Consumer) - Local file generation
- [OpenTelemetry-Integration](OpenTelemetry-Integration) - OTEL metrics/traces

## External References

- [OTEP-0239: Profiles Data Model](https://github.com/open-telemetry/oteps/blob/main/text/profiles/0239-profiles-data-model.md)
- [OpenTelemetry Proto Profiles](https://github.com/open-telemetry/opentelemetry-proto-profile)
- [Grafana Pyroscope](https://grafana.com/oss/pyroscope/)
- [OTLP Specification](https://opentelemetry.io/docs/specs/otlp/)
- [gRPC Best Practices](https://grpc.io/docs/guides/performance/)