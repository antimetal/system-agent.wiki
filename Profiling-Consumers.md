# Profiling Consumers

## Overview

The Antimetal Agent implements a consumer-based profiling pipeline that follows the same architectural pattern as the metrics pipeline. This design allows the eBPF profiler to emit raw `ProfileStats` events while multiple specialized consumers handle format conversion, export, and storage for different observability backends.

The profiling consumers architecture enables simultaneous export to multiple destinations, including native Datadog continuous profiling, OpenTelemetry-compatible backends, and local perf.data files for Linux perf tools analysis.

## Architecture

### Data Flow Pipeline

```mermaid
graph LR
    A[eBPF Profiler] --> B[ProfileStats]
    B --> C[performance.Event]
    C --> D[MetricsRouter]

    D --> E[Datadog Consumer]
    D --> F[OTLP Consumer]
    D --> G[PerfData Consumer]

    E --> H[pprof format]
    F --> I[OTLP Profile]
    G --> J[perf.data files]

    H --> K[Datadog Agent]
    I --> L[OTLP Collector]
    J --> M[perf report]
```

### Key Design Principles

1. **Separation of Concerns**: The profiler focuses solely on eBPF data collection, while consumers handle format-specific conversion and export
2. **Multiple Simultaneous Outputs**: All three consumers can run in parallel, each receiving the same ProfileStats events
3. **Consistent Architecture**: Reuses the same `MetricsRouter` infrastructure and `Consumer` interface as metrics
4. **Streaming-Ready**: Time-windowed collection provides incremental delivery without massive aggregation
5. **No Format Lock-In**: New consumers can be added without modifying the profiler core

## ProfileStats Data Structure

The profiler emits `ProfileStats` containing raw profiling data:

```go
type ProfileStats struct {
    CollectionTime time.Time       // When collection started
    Duration       time.Duration   // Collection window duration
    EventName      string         // Perf event name (e.g., "cpu-cycles")
    EventType      uint32         // Perf event type
    EventConfig    uint64         // Perf event config
    SamplePeriod   uint64         // Sampling period/frequency
    SampleCount    uint64         // Total samples collected
    LostSamples    uint64         // Samples lost due to ring buffer overflow
    DroppedSamples uint64         // Samples dropped during processing
    Stacks         []ProfileStack // Collected stack traces
    Processes      map[int32]ProfileProcess // Process metadata
}
```

Each `ProfileStack` contains:
- User and kernel stack traces (addresses)
- Process and thread IDs
- CPU number
- Sample count for this stack

## Available Consumers

### 1. Datadog Consumer

**Purpose**: Native integration with Datadog Continuous Profiler

**Key Features**:
- Converts ProfileStats to pprof format
- Uploads via HTTP multipart/form-data to Datadog Agent
- Automatic tagging (service, env, version, host, cluster)
- 60-second upload intervals (Datadog standard)

**Output**: pprof format profiles viewable in Datadog APM → Profiling UI

See [Datadog-Profiling-Integration](Datadog-Profiling-Integration) for detailed configuration and usage.

### 2. OTLP Profiling Consumer

**Purpose**: Export to OpenTelemetry-compatible backends (Grafana Pyroscope, Jaeger, etc.)

**Key Features**:
- Converts ProfileStats to OTLP Profile format
- Builds proper lookup tables (string_table, locations, functions)
- Deduplication of location/function entries
- Configurable export intervals and batching

**Output**: OTLP Profile format over gRPC

See [OTLP-Profiling-Consumer](OTLP-Profiling-Consumer) for detailed configuration and usage.

### 3. PerfData Consumer

**Purpose**: Generate perf.data files for local analysis with Linux perf tools

**Key Features**:
- Writes standard perf.data format files
- Time-based and size-based file rotation
- Configurable retention (keep N files)
- Compatible with `perf report` and flamegraph tools

**Output**: Binary perf.data files on local filesystem

See [PerfData-Consumer](PerfData-Consumer) for detailed configuration and usage.

## Configuration

### Command-Line Flags

Each consumer can be independently enabled and configured:

#### Datadog Consumer
```bash
--enable-profiling-datadog              # Enable Datadog consumer
--profiling-datadog-agent=URL           # Agent endpoint (default: localhost:8126)
--profiling-datadog-service=NAME        # Service name tag
--profiling-datadog-env=ENV             # Environment tag (production, staging, dev)
```

#### OTLP Consumer
```bash
--enable-profiling-otlp                 # Enable OTLP consumer
--profiling-otlp-endpoint=HOST:PORT     # OTLP gRPC endpoint
--profiling-otlp-insecure               # Disable TLS
```

#### PerfData Consumer
```bash
--enable-profiling-perfdata             # Enable perf.data writer
--profiling-perfdata-path=/path         # Output directory for files
```

### Multi-Consumer Configuration

Run all three consumers simultaneously for maximum flexibility:

```bash
./agent \
  --enable-profiling-datadog \
  --profiling-datadog-service=my-service \
  --profiling-datadog-env=production \
  --enable-profiling-otlp \
  --profiling-otlp-endpoint=pyroscope:4317 \
  --enable-profiling-perfdata \
  --profiling-perfdata-path=/var/lib/antimetal/profiles
```

## Consumer Implementation Pattern

All profiling consumers follow a consistent implementation pattern:

### 1. Configuration (`config.go`)

Each consumer defines its configuration structure:

```go
type Config struct {
    // Consumer-specific settings
    Endpoint        string        // For network-based consumers
    OutputPath      string        // For file-based consumers
    ExportInterval  time.Duration // How often to export
    MaxQueueSize    int           // Buffer size
    // Additional backend-specific options
}
```

### 2. Consumer Interface (`consumer.go`)

Implements the standard `metrics.Consumer` interface:

```go
type Consumer interface {
    Name() string
    Consume(event MetricEvent) error
    Start(ctx context.Context) error
    Stop() error
    Health() *ConsumerHealth
}
```

### 3. Format Conversion

Each consumer implements its own conversion logic:
- **Datadog**: `ProfileStats` → pprof format
- **OTLP**: `ProfileStats` → OTLP Profile protobuf
- **PerfData**: `ProfileStats` → perf.data binary format

### 4. Export/Storage

Handles backend-specific export:
- **Network consumers**: HTTP/gRPC with retry logic
- **File consumers**: Rotation and retention management

## Integration with MetricsRouter

The profiling consumers integrate seamlessly with the existing metrics infrastructure:

### Event Flow

1. **Profiler emits event**:
   ```go
   event := performance.Event{
       Metric: MetricTypeProfile,
       Data:   profileStats,
   }
   ```

2. **Performance Manager adds metadata**:
   ```go
   metricEvent := metrics.MetricEvent{
       Type:        metrics.MetricTypeProfile,
       Data:        event.Data,
       NodeName:    m.nodeName,
       ClusterName: m.clusterName,
   }
   ```

3. **MetricsRouter distributes to consumers**:
   - Each registered consumer receives the event
   - Consumers process independently
   - Backpressure handled per consumer

### Consumer Registration

Consumers are registered at startup based on configuration:

```go
if cfg.EnableProfilingDatadog {
    router.AddConsumer(datadog.NewConsumer(datadogConfig))
}
if cfg.EnableProfilingOTLP {
    router.AddConsumer(otlpprofiles.NewConsumer(otlpConfig))
}
if cfg.EnableProfilingPerfData {
    router.AddConsumer(perfdata.NewConsumer(perfdataConfig))
}
```

## Benefits of Consumer Architecture

### Separation of Concerns
- **Profiler**: Focuses on efficient eBPF data collection
- **Consumers**: Handle format-specific complexity
- **Router**: Manages distribution and backpressure

### Flexibility
- Enable/disable consumers independently
- Different configuration per consumer
- Easy to add new backends

### Performance
- Consumers process asynchronously
- Buffering prevents data loss
- Parallel processing for multiple outputs

### Maintainability
- Consistent pattern across all consumers
- Isolated testing of each component
- Clear interfaces and responsibilities

## Performance Characteristics

### Resource Usage

| Component | CPU Overhead | Memory Usage | Network/Disk |
|-----------|-------------|--------------|--------------|
| **Datadog Consumer** | <0.1% | ~1-10 MB buffer | ~1-10 KB/s upload |
| **OTLP Consumer** | <0.1% | ~1-10 MB buffer | ~5-20 KB/s upload |
| **PerfData Consumer** | <0.1% | ~4 KB buffer | ~10-100 KB/s write |

### Scalability

- **Buffering**: Each consumer maintains its own buffer
- **Backpressure**: Router drops events if consumer can't keep up
- **Concurrent Processing**: Consumers run in separate goroutines

## Troubleshooting

### Verify Consumer Registration

Check logs for startup messages:
```
"Datadog profiling consumer started and registered"
"OTLP profiling consumer started and registered"
"PerfData consumer started and registered"
```

### Monitor Consumer Health

Each consumer exports health metrics:
```go
health := consumer.Health()
// Check: EventsProcessed, EventsDropped, LastExport, IsHealthy
```

### Common Issues

**No data exported**:
- Verify profiler is running (check ProfileCollectionConfig)
- Check consumer is enabled (command-line flags)
- Review logs for consumer errors

**High resource usage**:
- Reduce profiling frequency (increase sample_period)
- Increase export intervals
- Adjust buffer sizes

**Data loss**:
- Check for "events dropped" messages
- Increase consumer buffer sizes
- Reduce profiling frequency

## Future Enhancements

### Symbol Resolution
Currently, stack traces contain raw addresses. Future versions may add:
- In-agent symbol resolution using `/proc/[pid]/maps`
- Function name mapping via ELF parsing
- Symbol caching for efficiency

### Additional Consumers
Potential future consumers:
- **Prometheus**: Export as exemplars
- **Elasticsearch**: Direct indexing
- **S3/GCS**: Long-term storage
- **Custom webhooks**: User-defined endpoints

### Enhanced Filtering
Per-consumer filtering options:
- Process name/PID filtering
- CPU core filtering
- Sampling rate adjustment

## Related Documentation

- [Profiler-Collector](Profiler-Collector) - eBPF profiler implementation
- [Datadog-Profiling-Integration](Datadog-Profiling-Integration) - Datadog consumer details
- [OTLP-Profiling-Consumer](OTLP-Profiling-Consumer) - OTLP consumer details
- [PerfData-Consumer](PerfData-Consumer) - perf.data consumer details
- [ProfileCollectionConfig](ProfileCollectionConfig) - Profiler configuration
- [Metrics-Pipeline-Architecture](Metrics-Pipeline-Architecture) - Metrics pipeline design
- [Performance-Monitoring](Performance-Monitoring) - Performance subsystem overview