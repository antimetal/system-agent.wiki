# Datadog Profiling Integration

## Overview

The Antimetal Agent provides native integration with Datadog Continuous Profiler through a dedicated consumer that converts eBPF profiling data to pprof format and uploads it directly to the Datadog Agent. This enables system-wide CPU profiling visible in the Datadog APM interface without requiring application instrumentation.

The integration leverages Datadog's standard profiling intake API, making profiles appear alongside your existing APM traces, metrics, and logs for comprehensive observability.

## How It Works

### Architecture

```mermaid
graph TD
    A[eBPF Profiler<br/>Kernel Space] --> B[ProfileStats<br/>Raw Stack Traces]
    B --> C[Datadog Consumer]

    C --> D[pprof Converter<br/>Stack → pprof format]
    D --> E[HTTP Upload<br/>multipart/form-data]
    E --> F[Datadog Agent<br/>:8126/profiling/v1/input]

    F --> G[Datadog Backend]
    G --> H[Continuous Profiler UI<br/>Flame Graphs & Analysis]

    style A fill:#e1f5fe
    style C fill:#fff3e0
    style F fill:#f3e5f5
    style H fill:#e8f5e9
```

### Data Flow

1. **Collection**: eBPF profiler collects stack traces at configured intervals
2. **Buffering**: Datadog consumer buffers profiles for batching
3. **Conversion**: ProfileStats converted to pprof protobuf format
4. **Tagging**: Service, environment, version, host, and cluster tags added
5. **Upload**: HTTP POST to Datadog Agent profiling intake
6. **Visualization**: Profiles appear in Datadog APM → Profiling UI

## Configuration

### Quick Start

Enable Datadog profiling with minimal configuration:

```bash
./agent \
  --enable-profiling-datadog \
  --profiling-datadog-service=my-service \
  --profiling-datadog-env=production
```

This assumes:
- Datadog Agent running on `localhost:8126`
- Agent has profiling intake enabled
- Default upload interval of 60 seconds

### Full Configuration Options

| Flag | Default | Description |
|------|---------|-------------|
| `--enable-profiling-datadog` | `false` | Enable Datadog profiling consumer |
| `--profiling-datadog-agent` | `http://localhost:8126/profiling/v1/input` | Datadog Agent profiling intake endpoint |
| `--profiling-datadog-service` | `antimetal-agent` | Service name for profile tagging |
| `--profiling-datadog-env` | `production` | Environment (production, staging, dev, etc.) |

### Advanced Configuration

For containerized deployments or remote agents:

```bash
./agent \
  --enable-profiling-datadog \
  --profiling-datadog-agent=http://datadog-agent.monitoring:8126/profiling/v1/input \
  --profiling-datadog-service=kubernetes-profiling \
  --profiling-datadog-env=production
```

## Datadog Agent Setup

### Prerequisites

The Datadog Agent must have profiling intake enabled. This is typically enabled by default in recent versions.

#### Verify in datadog.yaml

```yaml
apm_config:
  enabled: true
  profiling_dd_url: https://intake.profile.datadoghq.com/v1/input
  profiling_enabled: true
```

#### For Containerized Agents

Set environment variables:

```yaml
env:
  - name: DD_APM_ENABLED
    value: "true"
  - name: DD_PROFILING_ENABLED
    value: "true"
  - name: DD_APM_NON_LOCAL_TRAFFIC
    value: "true"  # If agent is on different host
```

### Verification

Test that the Agent is accepting profiling data:

```bash
# Should return 405 Method Not Allowed (POST required)
curl -v http://localhost:8126/profiling/v1/input

# Check agent status
datadog-agent status | grep -i profiling
```

## pprof Format Details

### Conversion Process

The Datadog consumer converts raw ProfileStats to pprof format:

#### Input: ProfileStats
```go
type ProfileStats struct {
    Stacks []ProfileStack {
        UserStack:   []uint64{0x7fff12345678, ...}  // Raw addresses
        KernelStack: []uint64{0xffff88001234, ...}
        Count:       42
        PID:         1234
        TID:         5678
        CPU:         3
    }
    EventName:    "cpu-cycles"
    SamplePeriod: 1000000
}
```

#### Output: pprof Profile
```protobuf
Profile {
    sample_type: [{type: "samples", unit: "count"}]
    sample: [
        {
            location_id: [1, 2, 3, ...]  // Stack trace
            value: [42]                  // Sample count
            label: [
                {key: "pid", str: "1234"},
                {key: "tid", str: "5678"},
                {key: "cpu", num: 3}
            ]
        }
    ]
    location: [
        {id: 1, address: 0x7fff12345678, function_id: 1}
    ]
    function: [
        {id: 1, name: "0x7fff12345678"}  // Hex for now
    ]
}
```

### Profile Metadata

Each profile includes metadata for Datadog's backend:

```json
{
    "family": "ebpf",
    "format": "pprof",
    "profiling_type": "cpu",
    "tags": [
        "service:my-service",
        "env:production",
        "version:1.0.0",
        "host:node-123",
        "cluster_name:prod-cluster"
    ]
}
```

## Viewing Profiles in Datadog

### Navigation

1. **Go to APM → Profiling** in Datadog UI
2. **Filter by Service**: Select your `--profiling-datadog-service` value
3. **Select Time Range**: Profiles appear with ~1-2 minute delay

### Available Views

#### Flame Graph
- Visualizes CPU time distribution across call stacks
- Width represents time spent in function
- Click to zoom into specific call paths

#### Top Functions
- Lists functions consuming most CPU time
- Shows self time vs total time
- Useful for identifying hotspots

#### Timeline View
- Shows profiling data over time
- Correlate with metrics and traces
- Identify performance regression points

### Profile Types

The Datadog UI will show profiles tagged as:
- **Type**: CPU Profiling
- **Source**: eBPF
- **Event**: Based on your perf event (e.g., "cpu-cycles", "cpu-clock")

## Integration with Existing Datadog Setup

### With Datadog APM

If you're already using Datadog APM:
- Profiles automatically correlate with service tags
- Use same service name for traces and profiles
- Profiles appear in trace flame graphs (if timing aligns)

### With Datadog Metrics

Cross-reference profiles with metrics:
- High CPU usage in metrics? Check profiles for that time
- Memory spike? Look at allocation profiles (future feature)
- Latency increase? Examine profile hotspots

### With Datadog Logs

Correlate performance issues with logs:
- Find error spike in logs
- Check profiles at same timestamp
- Identify code paths causing errors

## Multi-Consumer Setup

Run Datadog alongside other profiling consumers:

```bash
./agent \
  --enable-profiling-datadog \
  --profiling-datadog-service=my-service \
  --profiling-datadog-env=production \
  --enable-profiling-otlp \
  --profiling-otlp-endpoint=grafana:4317 \
  --enable-profiling-perfdata \
  --profiling-perfdata-path=/var/profiles
```

**Benefits**:
- **Datadog**: Production monitoring and alerting
- **OTLP**: Alternative visualization in Grafana/Pyroscope
- **PerfData**: Detailed local analysis with perf tools

## Performance Characteristics

### Resource Usage

| Metric | Value | Description |
|--------|-------|-------------|
| **CPU Overhead** | <0.1% | pprof conversion and HTTP upload |
| **Memory Buffer** | 1-10 MB | Depends on unique stacks |
| **Network Bandwidth** | 1-10 KB/s | Compressed pprof upload |
| **Upload Frequency** | 60 seconds | Configurable via code |
| **Upload Size** | 10-100 KB | Per upload batch |

### Scalability

- **Batching**: Profiles buffered and uploaded together
- **Compression**: pprof format is highly compressed
- **Deduplication**: Shared locations reduce size
- **Async Upload**: Non-blocking HTTP client

## Troubleshooting

### Common Issues

#### No Profiles in Datadog UI

**Symptoms**: No data appears in APM → Profiling

**Check**:
1. Consumer is enabled: `--enable-profiling-datadog`
2. Service name matches filter: exact match required
3. Agent is reachable: `curl http://localhost:8126/profiling/v1/input`
4. Agent has profiling enabled: Check `datadog.yaml`
5. Look for errors in agent logs: `tail -f /var/log/datadog/agent.log`

#### Upload Failures

**Symptoms**: Errors in agent logs about profile upload

**Common Causes**:
- **Connection refused**: Agent not running or wrong port
- **400 Bad Request**: Agent profiling not enabled
- **413 Entity Too Large**: Profile too large (rare)
- **503 Service Unavailable**: Agent overloaded

**Solutions**:
```bash
# Verify agent is listening
netstat -tlnp | grep 8126

# Check agent configuration
datadog-agent configcheck

# Test manual upload
curl -X POST http://localhost:8126/profiling/v1/input \
  -F "format=pprof" \
  -F "family=ebpf" \
  -F "tags[]=service:test"
```

#### Missing Stack Symbols

**Symptoms**: Profiles show hex addresses instead of function names

**Current Behavior**: This is expected - symbol resolution is not yet implemented

**Workarounds**:
- Use address ranges to identify hot code sections
- Cross-reference with application maps
- Future versions will add symbol resolution

### Debug Logging

Enable verbose logging to troubleshoot:

```bash
# In agent configuration
LOG_LEVEL=debug ./agent --enable-profiling-datadog ...

# Look for messages like:
"Datadog profiling consumer started"
"Converting profile to pprof format"
"Uploading profiles to Datadog"
"Successfully uploaded profile batch"
```

### Validation Commands

```bash
# Check if profiler is running
ps aux | grep agent | grep profiling

# Monitor upload activity
tcpdump -i any port 8126 -A | grep profiling

# Check Datadog Agent metrics
curl -s http://localhost:8126/debug/vars | grep profiling

# Verify profile generation
ls -la /proc/*/maps  # Should be accessible
```

## Comparison with Datadog's Native Profiler

| Feature | Datadog SDK Profiler | Antimetal eBPF Profiler |
|---------|---------------------|------------------------|
| **Installation** | Add to application code | System-wide, no code changes |
| **Language Support** | Go, Java, Python, etc. | All languages (kernel-level) |
| **Overhead** | 1-4% per application | 1-2% system-wide |
| **Visibility** | Application only | Application + kernel + system |
| **Instrumentation** | Required | Not required |
| **Containerized Apps** | Per-container setup | Single agent for all |
| **Symbol Resolution** | Automatic | Manual (for now) |
| **APM Correlation** | Full integration | Basic integration |

## Best Practices

### Service Naming

- Use consistent service names across APM, metrics, and profiles
- Follow Datadog naming conventions (lowercase, hyphens)
- Group related services with prefixes (e.g., `api-gateway`, `api-auth`)

### Environment Tagging

- Use standard environments: `production`, `staging`, `development`
- Keep environment names consistent across all telemetry
- Use the same env tag for all services in an environment

### Upload Frequency

- Default 60 seconds matches Datadog SDKs
- Don't reduce below 30 seconds (unnecessary overhead)
- Consider 120 seconds for low-traffic services

### Resource Management

- Monitor agent memory usage with profiles enabled
- Set appropriate buffer sizes for your workload
- Use sampling to reduce overhead if needed

## Advanced Use Cases

### Continuous Profiling in CI/CD

Profile performance tests in CI:

```yaml
# .github/workflows/perf-test.yml
- name: Run performance test with profiling
  run: |
    ./agent --enable-profiling-datadog \
            --profiling-datadog-service=ci-perf-test \
            --profiling-datadog-env=ci &
    ./run-perf-tests.sh
    kill %1
```

### Multi-Cluster Profiling

Profile across multiple Kubernetes clusters:

```bash
# Add cluster name to tags
--profiling-datadog-service=api-gateway \
--node-name=$NODE_NAME \
--cluster-name=$CLUSTER_NAME
```

Profiles will be tagged with cluster name for filtering.

### Profiling Specific Workloads

The control plane can deploy ProfileCollectionConfig files to target specific events:

```yaml
# profile-cache-misses.yaml (generated by control plane)
type:
  type: "antimetal.agent.v1.ProfileCollectionConfig"
name: "profile-cache-misses"
version: "1"
data: "Cg1jYWNoZS1taXNzZXMQkE4="
# Decodes to: event_name="cache-misses", sample_period=10000
```

The Datadog consumer automatically processes these specialized profiles when available.

> **Note**: ProfileCollectionConfig files are machine-generated by the control plane based on profiling requirements.

## Limitations

### Current Limitations

1. **Symbol Resolution**: Addresses shown as hex values
2. **APM Correlation**: Limited trace-profile correlation
3. **Language Detection**: No automatic language tagging
4. **Container Attribution**: All processes profiled together

### Planned Improvements

- Symbol resolution via `/proc/[pid]/maps`
- Enhanced APM integration
- Per-container profile separation
- Dynamic tag enrichment

## FAQ

### Can I use this with Datadog's native profiler?

No, use one or the other. Running both would duplicate data and increase overhead.

### How much does it cost?

Profiling usage counts toward your Datadog APM quota. Check your Datadog contract for specific pricing.

### Does it work with Datadog's eBPF profiler?

This replaces Datadog's experimental eBPF profiler (otel-profiling-agent). Use this instead since you already have the eBPF infrastructure.

### Can I filter which processes get profiled?

Not yet, but process filtering is planned. Currently profiles all processes system-wide.

### Is symbol resolution required?

No, profiles are useful even without symbols. You can identify hot code paths by address ranges and correlate with deployments.

## Related Documentation

- [Profiling-Consumers](Profiling-Consumers) - Consumer architecture overview
- [Profiler-Collector](Profiler-Collector) - eBPF profiler implementation
- [ProfileCollectionConfig](ProfileCollectionConfig) - Profiler configuration
- [OTLP-Profiling-Consumer](OTLP-Profiling-Consumer) - OpenTelemetry profiling export
- [PerfData-Consumer](PerfData-Consumer) - Local perf.data generation

## External References

- [Datadog Profiling Documentation](https://docs.datadoghq.com/profiler/)
- [Datadog Agent Configuration](https://docs.datadoghq.com/agent/guide/agent-configuration-files/)
- [pprof Format Specification](https://github.com/google/pprof/blob/main/doc/README.md)
- [Datadog Profiling API](https://docs.datadoghq.com/api/latest/profiling/)