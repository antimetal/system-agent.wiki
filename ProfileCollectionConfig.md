# ProfileCollectionConfig

## Overview

ProfileCollectionConfig enables disk-based configuration of the eBPF CPU profiler in the Antimetal System Agent. This configuration mechanism allows users to specify profiling parameters through YAML or JSON configuration files, eliminating the need for code changes when adjusting profiling behavior. The configuration follows a single-event-per-profiler model, where each configuration instance controls one profiler collecting one specific perf event.

The configuration system intelligently applies defaults based on event types and validates settings to ensure proper profiler operation. It supports both hardware PMU events (for bare metal deployments) and software events (for virtualized environments).

## Technical Details

| Property | Value |
|----------|-------|
| **Configuration Type** | `ProfileCollectionConfig` |
| **Supported Formats** | YAML, JSON |
| **Platform** | Linux only (kernel 5.15+) |
| **Availability** | System Agent v2.0.0+ |
| **Required Components** | eBPF support, perf_event subsystem |

### Design Philosophy

The ProfileCollectionConfig follows a **single event per profiler** design pattern. This architectural decision ensures:
- Clear configuration semantics - each config file represents one profiling intent
- Simplified resource management - each profiler instance manages its own lifecycle
- Flexible composition - multiple events are handled by multiple configuration files
- Predictable behavior - no complex event multiplexing or scheduling

To profile multiple events simultaneously, create multiple ProfileCollectionConfig instances, each specifying a different event.

## Configuration Schema

### Full Configuration Structure

```yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-config-name
spec:
  event_name: "cpu-cycles"      # Required: perf event to sample
  sample_period: 1000000         # Optional: sampling frequency
  interval_seconds: 60           # Optional: profile emission interval
  max_stack_depth: 127           # Optional: reserved for future use
  process_filters:               # Optional: reserved for future use
    - include: []
    - exclude: []
```

### Field Descriptions

| Field | Type | Required | Description | Default |
|-------|------|----------|-------------|---------|
| `event_name` | string | Yes | Perf event to sample (e.g., "cpu-cycles", "cpu-clock") | None |
| `sample_period` | int64 | No | Sampling frequency/period | Hardware: 1,000,000<br>Software: 10,000,000 |
| `interval_seconds` | int32 | No | How often to emit collected profiles | 60 seconds |
| `max_stack_depth` | int32 | No | Maximum stack frames to capture (future use) | 127 |
| `process_filters` | object | No | Process inclusion/exclusion rules (future use) | None |

## Event Types and Compatibility

### Hardware Events (Require Bare Metal)

Hardware events require physical CPU Performance Monitoring Unit (PMU) access and are only available on bare metal servers:

| Event Name | Description | Typical Use Case | Sample Period |
|------------|-------------|------------------|---------------|
| `cpu-cycles` | CPU clock cycles | General CPU profiling | 1,000,000 |
| `instructions` | Retired instructions | IPC analysis | 1,000,000 |
| `cache-references` | Cache accesses | Memory optimization | 100,000 |
| `cache-misses` | Cache miss events | Cache efficiency | 10,000 |
| `branch-instructions` | Branch instructions | Control flow analysis | 100,000 |
| `branch-misses` | Branch mispredictions | Branch predictor tuning | 10,000 |
| `bus-cycles` | Bus cycles | System bandwidth | 100,000 |

### Software Events (Work Everywhere)

Software events are kernel-provided and work in all environments including VMs and containers:

| Event Name | Description | Typical Use Case | Sample Period |
|------------|-------------|------------------|---------------|
| `cpu-clock` | CPU time sampling | General profiling in VMs | 10,000,000 ns |
| `task-clock` | Task CPU time | Process-specific profiling | 10,000,000 ns |
| `page-faults` | Page fault events | Memory access patterns | 1,000 |
| `context-switches` | Context switch events | Scheduling analysis | 1,000 |
| `cpu-migrations` | CPU migration events | NUMA/affinity analysis | 100 |
| `minor-faults` | Minor page faults | Working set analysis | 1,000 |
| `major-faults` | Major page faults | Disk I/O impact | 100 |

## Configuration Examples

### Bare Metal Production Configuration

For production bare metal servers with full PMU access:

```yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-hardware-prod
spec:
  event_name: "cpu-cycles"
  sample_period: 1000000        # 1M cycles between samples
  interval_seconds: 60          # Emit profiles every minute
```

### Virtual Machine Configuration

For VMs and containers without PMU access:

```yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-software-vm
spec:
  event_name: "cpu-clock"
  sample_period: 10000000       # 10ms between samples
  interval_seconds: 30          # Emit profiles every 30 seconds
```

### High-Frequency Profiling

For detailed analysis with higher sampling rate:

```yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-high-frequency
spec:
  event_name: "cpu-cycles"
  sample_period: 100000         # 100K cycles (10x more samples)
  interval_seconds: 10          # Emit more frequently
```

### Memory Profiling Configuration

For memory access pattern analysis:

```yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-memory-access
spec:
  event_name: "cache-misses"
  sample_period: 10000          # Sample every 10K cache misses
  interval_seconds: 60
```

### Multiple Event Profiling

To profile multiple events simultaneously, create separate configuration files:

```yaml
# profile-cycles.yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-cycles
spec:
  event_name: "cpu-cycles"
  sample_period: 1000000
---
# profile-instructions.yaml
apiVersion: antimetal.com/v1
kind: ProfileCollectionConfig
metadata:
  name: profile-instructions
spec:
  event_name: "instructions"
  sample_period: 1000000
```

## Implementation Details

### Configuration Loading

The System Agent's configuration loader watches for ProfileCollectionConfig files and processes them:

1. **Discovery**: Config loader scans for `*.yaml` and `*.json` files
2. **Parsing**: Validates YAML/JSON structure and required fields
3. **Validation**: Ensures `event_name` is present and recognized
4. **Manager Registration**: Passes config to Performance Manager
5. **Profiler Creation**: Manager creates profiler instance with config

### Configuration Processing Flow

```
ConfigLoader --> Parser --> Validator --> Manager --> ProfilerCollector
     ↓            ↓           ↓             ↓              ↓
  Scan files   Parse YAML  Check fields  Register    Create eBPF
                           Validate event            Attach to event
```

### Smart Defaults

The system applies intelligent defaults based on event type:

```go
// Hardware events (PMU-based)
if isHardwareEvent(eventName) {
    if samplePeriod == 0 {
        samplePeriod = 1_000_000  // 1M events
    }
}

// Software events (time-based)
if isSoftwareEvent(eventName) {
    if samplePeriod == 0 {
        samplePeriod = 10_000_000  // 10ms
    }
}

// Profile emission interval
if intervalSeconds == 0 {
    intervalSeconds = 60  // 1 minute default
}
```

### Profiler Lifecycle

Each ProfileCollectionConfig instance controls one profiler's lifecycle:

1. **Creation**: Config triggers profiler instantiation
2. **Initialization**: eBPF programs loaded and verified
3. **Attachment**: Programs attached to specified perf event
4. **Collection**: Samples collected at configured rate
5. **Emission**: Profiles emitted at interval_seconds
6. **Cleanup**: Resources released when config removed

## Platform Considerations

### Bare Metal Requirements

For hardware events on bare metal:
- Linux kernel 5.15+ with CONFIG_PERF_EVENTS
- CPU with PMU support (most modern x86_64, ARM64)
- Access to `/sys/bus/event_source/devices/cpu/`
- CAP_BPF and CAP_PERFMON capabilities (or root)

### Virtual Machine Limitations

In virtualized environments:
- Hardware PMU events not available (no passthrough)
- Use software events (cpu-clock, task-clock)
- Performance overhead slightly higher
- Sample accuracy depends on hypervisor scheduling

### Container Deployment

When running in containers:
- Mount `/sys` for event discovery: `-v /sys:/sys:ro`
- Required capabilities: `CAP_BPF`, `CAP_PERFMON`
- For hardware events: must run on bare metal nodes
- Consider pod affinity for consistent profiling

## Configuration Management

### File Locations

ProfileCollectionConfig files can be placed in:

```
/etc/antimetal/configs/          # System-wide configurations
├── profile-cycles.yaml          # Individual config files
├── profile-instructions.yaml
└── profile-software.yaml

/var/lib/antimetal/configs/      # Runtime configurations
└── profiles/                    # Organized in subdirectories
    ├── hardware/
    │   ├── cycles.yaml
    │   └── cache.yaml
    └── software/
        └── cpu-clock.yaml
```

### Dynamic Updates

Configurations support hot-reloading:
- Add new config file → profiler starts automatically
- Modify existing config → profiler restarts with new settings
- Remove config file → profiler stops and cleans up

### Configuration Validation

The parser validates configurations and reports errors:

```bash
# Check configuration validity
antimetal-agent validate-config profile-config.yaml

# Example validation errors:
ERROR: Missing required field 'event_name'
ERROR: Unknown event type 'invalid-event'
ERROR: Invalid sample_period: must be positive integer
```

## Troubleshooting

### Common Issues

**No profiles generated**
- Verify event_name is supported on platform
- Check kernel version (5.15+ required)
- Ensure proper capabilities (CAP_BPF, CAP_PERFMON)
- Confirm event available: `ls /sys/bus/event_source/devices/`

**"No such file or directory" errors**
- Running in VM without hardware event support
- Switch to software events (cpu-clock, task-clock)

**High overhead**
- Increase sample_period to reduce sampling frequency
- Use longer interval_seconds for less frequent emission
- Consider sampling specific processes (future feature)

**Missing stack traces**
- Ensure kernel compiled with frame pointers
- Check CONFIG_FRAME_POINTER=y in kernel config
- Verify eBPF stack walking supported

### Debugging Commands

```bash
# Check available perf events
ls -la /sys/bus/event_source/devices/

# Verify PMU availability (hardware events)
ls -la /sys/bus/event_source/devices/cpu/

# Test event with perf tool
perf record -e cpu-cycles -a -- sleep 1

# Check agent logs for profiler status
kubectl logs -n antimetal-system agent-pod | grep -i profil

# Validate configuration file
antimetal-agent validate-config /path/to/config.yaml
```

## Best Practices

### Sampling Period Selection

Choose sample_period based on workload:
- **CPU-intensive**: Higher frequency (100K-1M events)
- **I/O-bound**: Lower frequency (1M-10M events)
- **Production**: Balance overhead vs detail (1M default)
- **Debugging**: Maximum detail (10K-100K events)

### Event Selection Strategy

Select events based on investigation goals:
- **General profiling**: cpu-cycles or cpu-clock
- **Efficiency analysis**: instructions + cpu-cycles (IPC)
- **Memory optimization**: cache-misses, cache-references
- **Branch prediction**: branch-misses, branch-instructions

### Resource Management

Manage profiler resources effectively:
- Limit concurrent profilers to 2-3 per node
- Use appropriate interval_seconds (30-300s)
- Monitor overhead with `mpstat` or `top`
- Disable unnecessary profilers in production

### Configuration Organization

Organize configs for maintainability:
```
configs/
├── production/           # Stable production configs
│   └── cpu-cycles.yaml
├── debugging/           # Temporary debug configs
│   └── high-freq.yaml
└── experimental/        # Testing new events
    └── cache-analysis.yaml
```

## Future Enhancements

Planned features for future releases:

### Process Filtering (v2.1.0)
```yaml
spec:
  process_filters:
    include:
      - name: "nginx"
      - pid: [1234, 5678]
    exclude:
      - name: "systemd*"
```

### Stack Depth Control (v2.1.0)
```yaml
spec:
  max_stack_depth: 64  # Limit stack walking depth
```

### Conditional Profiling (v2.2.0)
```yaml
spec:
  conditions:
    cpu_threshold: 80     # Only profile when CPU > 80%
    memory_pressure: high # Profile during memory pressure
```

### Event Multiplexing (v3.0.0)
```yaml
spec:
  events:  # Multiple events in single profiler
    - name: "cpu-cycles"
      weight: 0.5
    - name: "instructions"
      weight: 0.5
```

## Related Documentation

- [Profiler Collector](Profiler-Collector) - Profiler implementation details
- [eBPF Development](eBPF-Development) - eBPF program development
- [Configuration Guide](Configuration-Guide) - General configuration overview
- [Performance Monitoring](Performance-Monitoring) - Performance subsystem architecture
- [Troubleshooting](Troubleshooting) - System-wide troubleshooting guide