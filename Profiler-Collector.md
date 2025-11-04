# Profiler Collector

The ProfilerCollector provides CPU profiling using eBPF with ring buffer streaming for real-time performance analysis. It uses CO-RE (Compile Once - Run Everywhere) technology for portability across kernel versions 4.18+.

## Overview

The profiler collector captures CPU sampling data using hardware Performance Monitoring Unit (PMU) events or software timers. It streams profile events through a ring buffer for minimal overhead and zero data loss.

### Key Features

- **Ring Buffer Streaming**: 8MB ring buffer for high-throughput, zero-loss sampling
- **Hardware PMU Events**: CPU cycles, instructions, cache references, branch predictions
- **Software Events**: CPU clock, task clock, context switches (virtualization-friendly)
- **Event Enumeration**: Automatic discovery of available perf events on the system
- **Fail-Fast Design**: Clear error messages with actionable alternatives
- **Cross-Platform Support**: Full Linux implementation with stub fallbacks

## Architecture

### eBPF Components

#### Ring Buffer Map

```c
struct {
    __uint(type, BPF_MAP_TYPE_RINGBUF);
    __uint(max_entries, 8 * 1024 * 1024);  // 8MB buffer
} events SEC(".maps");
```text

#### Profile Event Structure (32 bytes)

```c
struct profile_event {
    __u64 timestamp;        // nanoseconds since boot
    __s32 pid;              // process ID
    __s32 tid;              // thread ID
    __s32 user_stack_id;    // user stack trace ID
    __s32 kernel_stack_id;  // kernel stack trace ID
    __u32 cpu;              // CPU number
    __u32 flags;            // event flags
} __attribute__((packed));
```text

### Go Implementation

The userspace collector manages eBPF programs and processes events through several key components:

- **eBPF Program Management**: Loads and manages the compiled eBPF program
- **Perf Event Attachment**: Attaches the eBPF program to CPU performance events using direct syscalls
- **Ring Buffer Reader**: Efficiently streams events from kernel to userspace
- **Event Processing**: Converts raw events into structured profile data

For implementation details, see `pkg/performance/collectors/profiler.go`.

#### Perf Event Attachment Strategy

The profiler uses direct `unix.PerfEventOpen()` syscalls instead of cilium/ebpf's link abstractions. This design decision was made because:

1. **PMU vs Trace Events**: CPU profiling requires PMU (Performance Monitoring Unit) events, not trace events. The cilium/ebpf link functions (`link.Tracepoint()`, `link.Kprobe()`) are designed for trace events that fire at specific code points, not for sampling events that fire periodically based on counters.

2. **No PMU Support in cilium/ebpf**: The cilium/ebpf library intentionally stays independent of the Linux perf subsystem and doesn't provide functions for attaching to PMU events like `cpu-cycles` or `cpu-clock`.

3. **Industry Standard Pattern**: Production profilers (pprof, perf, BCC) all use the same direct syscall pattern:

   ```go
   // Open perf event
   fd, _ := unix.PerfEventOpen(attr, -1, cpu, -1, unix.PERF_FLAG_FD_CLOEXEC)
   // Attach eBPF program
   unix.IoctlSetInt(fd, unix.PERF_EVENT_IOC_SET_BPF, prog.FD())
   // Enable event
   unix.IoctlSetInt(fd, unix.PERF_EVENT_IOC_ENABLE, 0)
   ```

This approach gives us full control over sampling parameters and works with both hardware PMU events (on bare metal) and software events (in VMs).

#### Design Simplification: No Perf Event Array Map

Initially, we considered using a `BPF_MAP_TYPE_PERF_EVENT_ARRAY` map in the eBPF program to manage perf events. However, this was removed because:

- **Not needed for triggering**: Perf event arrays are primarily for sending events FROM kernel TO userspace (via `bpf_perf_event_output`), not for triggering programs
- **Direct attachment works**: The ioctl-based attachment directly associates the eBPF program with the perf event - no map needed
- **Simpler implementation**: Fewer moving parts means less complexity and easier debugging
- **Industry practice**: Most CPU profilers (pprof, perf) use direct attachment without perf event array maps

## Perf Event System

### Hardware Events (PMU)

Require Performance Monitoring Unit access - available on bare metal, limited in VMs:

- `cpu-cycles`: CPU cycles consumed by tasks
- `instructions`: Instructions executed
- `cache-references`: Cache references by tasks
- `cache-misses`: Cache misses by tasks
- `branch-instructions`: Branch instructions executed
- `branch-misses`: Branch mispredictions

### Software Events (Virtualization-Friendly)

Always available, work in virtualized environments:

- `cpu-clock`: High-resolution CPU timer
- `task-clock`: Task clock time
- `page-faults`: Total page faults
- `context-switches`: Context switches
- `cpu-migrations`: CPU migrations

### Event Enumeration

The profiler automatically discovers available events:

```go
// Get all available events
events, err := profiler.EnumerateAvailableEvents()

// Get just event names
names, err := profiler.GetAvailableEventNames()

// Get categorized summary
summary, err := profiler.GetEventSummary()

// Find specific event
event, err := profiler.FindEventByName("cpu-cycles")
```text

## Configuration

The profiler collector can be configured through two methods:

### File-Based Configuration (Recommended)

ProfileCollectionConfig files are **machine-generated by the Antimetal control plane** using the protobuf Object format:

```yaml
type:
  type: "antimetal.agent.v1.ProfileCollectionConfig"
name: "cpu-profiling"
version: "1"
data: "CgpjcHUtY3ljbGVzEMCEPRg8"  # base64-encoded protobuf
# Decodes to: event_name="cpu-cycles", sample_period=1000000, interval_seconds=60
```

> **Note**: These configuration files are automatically deployed by the control plane. Manual creation is not recommended as the data field requires proper protobuf serialization.

See [ProfileCollectionConfig](ProfileCollectionConfig) for complete configuration documentation including:
- Full configuration schema and field descriptions
- Hardware vs software event selection guide
- Platform-specific deployment examples
- Multi-event profiling strategies
- Configuration management and hot-reloading

### Programmatic Configuration

For direct integration, configure the profiler programmatically:

```go
config := performance.CollectionConfig{
    Interval: 60 * time.Second,  // Profile emission interval
}

profilerConfig := collectors.ProfilerConfig{
    Event: &collectors.PerfEventConfig{
        Name:         "cpu-cycles",
        SamplePeriod: 1000000,  // Sample every 1M cycles
    },
}
```

## Usage

### Basic Usage

```go
import (
    "github.com/antimetal/agent/pkg/performance"
    "github.com/antimetal/agent/pkg/performance/collectors"
)

// Create collector with Setup/Start pattern
config := performance.CollectionConfig{
    Interval: time.Second,
}
profiler, err := collectors.NewProfiler(logger, config)
if err != nil {
    log.Fatal(err)
}

// Setup profiler with specific event configuration
profilerConfig := collectors.ProfilerConfig{
    Event: &collectors.PerfEventConfig{
        Name: "cpu-clock",  // Use software event for VMs
        Type: 1,            // PERF_TYPE_SOFTWARE
        Config: 0,          // PERF_COUNT_SW_CPU_CLOCK
    },
}
if err := profiler.Setup(profilerConfig); err != nil {
    log.Fatal(err)
}

// Start profiling
ctx := context.Background()
eventChan, err := profiler.Start(ctx)
if err != nil {
    log.Fatal(err)
}

// Process events
for event := range eventChan {
    profileEvent := event.(*collectors.ProfileEvent)
    fmt.Printf("PID %d, CPU %d, Timestamp %d\n", 
        profileEvent.PID, profileEvent.CPU, profileEvent.Timestamp)
}
```text

### Error Handling

The profiler uses fail-fast design with actionable error messages:

```text
failed to attach hardware perf event 'cpu-cycles'. This usually means:
1. Running in a VM without PMU access
2. Missing CAP_SYS_ADMIN or CAP_PERFMON capabilities
3. Hardware PMU not available

Available events on this system: [cpu-clock, task-clock, page-faults, context-switches]

To use software events, explicitly configure the profiler with events like 'cpu-clock' or 'task-clock'.
```text

## Platform Support

### Linux Implementation

Full eBPF profiler with:

- Hardware and software perf event support
- Ring buffer streaming
- Event enumeration from `/sys/devices/cpu/events/`
- Capability checking

**Files:**

- `pkg/performance/collectors/profiler.go` - Main implementation
- `pkg/performance/collectors/profiler_perf_events.go` - Event enumeration
- `ebpf/src/profiler.bpf.c` - eBPF program
- `ebpf/include/profiler_types.h` - Shared data structures

### Non-Linux Stub

Provides compatible interface with error messages:

- `pkg/performance/collectors/profiler_stub.go` - Stub implementation
- `pkg/performance/collectors/profiler_perf_events_stub.go` - Event stubs

## Configuration

### Default Configuration

- **Sample Frequency**: 99 Hz (99 samples per second)
- **Ring Buffer Size**: 8MB
- **Default Event**: `cpu-cycles` (hardware PMU)
- **Channel Buffer**: 1000 events

### Capabilities Required

- `CAP_SYS_ADMIN` or `CAP_PERFMON` (Linux 5.8+)
- `CAP_BPF` (Linux 5.8+)
- Kernel version 4.18+ for CO-RE support

## Testing

### Unit Tests

```bash
go test ./pkg/performance/collectors -run TestProfiler
```text

### Integration Tests

```bash
go test -tags=integration ./pkg/performance/collectors -run TestProfilerIntegration
```text

### Hardware Tests (Bare Metal)

```bash
go test -tags=hardware ./pkg/performance/collectors -run TestProfilerHardware
```text

## Troubleshooting

### Common Issues

#### "no such file or directory" on perf_event_open

- **Cause**: Running in VM without PMU passthrough
- **Solution**: Use software events like `cpu-clock`, `task-clock`

#### "operation not permitted"

- **Cause**: Missing capabilities
- **Solution**: Run with `CAP_SYS_ADMIN` or `CAP_PERFMON`

#### "device or resource busy"

- **Cause**: PMU events already in use
- **Solution**: Check for other profiling tools, use software events

### Verification Commands

```bash
# Check perf event paranoid level
cat /proc/sys/kernel/perf_event_paranoid

# List available PMU devices
ls -la /sys/bus/event_source/devices/

# Test hardware events availability
perf list hw | head -5

# Check kernel version
uname -r
```text

### VM vs Bare Metal

| Environment | Hardware Events | Software Events | Best For |
|-------------|----------------|-----------------|----------|
| **VM/Container** | Limited/None | ✅ Available | Development, basic profiling |
| **Bare Metal** | ✅ Full PMU | ✅ Available | Production profiling, detailed analysis |

## Performance Considerations

### Overhead

- **Ring Buffer**: ~8MB memory overhead
- **Sampling Frequency**: 99Hz = ~1% CPU overhead
- **Event Processing**: Minimal userspace processing

### Data Loss Prevention

- Large ring buffer (8MB) prevents event loss
- Non-blocking event processing
- Configurable output channel buffering

### Optimization Tips

- Use hardware events on bare metal for accuracy
- Use software events in VMs for compatibility
- Adjust sampling frequency based on workload
- Monitor ring buffer usage for capacity planning

## Integration with System Agent

The profiler integrates with the performance monitoring system:

```go
// Registered automatically via init()
performance.Register(performance.MetricTypeProfile,
    func(logger logr.Logger, config performance.CollectionConfig) (performance.ContinuousCollector, error) {
        return NewProfiler(logger, config)
    },
)
```text

### Data Types

Profile events are converted to `performance.ProfileStats`:

```go
type ProfileStats struct {
    CollectionTime time.Time
    Duration       time.Duration
    EventName      string
    EventType      uint32
    EventConfig    uint64
    SamplePeriod   uint64
    SampleCount    uint64
    LostSamples    uint64
    DroppedSamples uint64
    Stacks         []ProfileStack
    Processes      map[int32]ProfileProcess
}
```text

### Profiling Consumers

The ProfileStats data is distributed to multiple specialized consumers that handle format conversion and export:

- **[Datadog Consumer](Datadog-Profiling-Integration)**: Converts to pprof format and uploads to Datadog Continuous Profiler
- **[OTLP Consumer](OTLP-Profiling-Consumer)**: Exports to OpenTelemetry-compatible backends (Grafana Pyroscope, Jaeger)
- **[PerfData Consumer](PerfData-Consumer)**: Writes perf.data files for local analysis with Linux perf tools

See [Profiling-Consumers](Profiling-Consumers) for the complete consumer architecture documentation.

## Current Limitations

### Known Issues (As of December 2024)

- **Stack Resolution Not Implemented**: Stack IDs are collected but not converted to function names
- **No Stack Aggregation**: The `stack_counts` map referenced in code doesn't exist in BPF program
- **Process Info Empty**: Process aggregation returns empty data
- **Missing APIs**: `EnumerateAvailableEvents()` and `GetAvailableEventNames()` don't exist yet
- **Default Configuration**: Wiki claims 99Hz but this isn't configured in code

### Working Features

- ✅ Event collection via ring buffer
- ✅ Direct syscall attachment to perf events
- ✅ Hardware and software event support
- ✅ Basic statistics (sample count, dropped events)
- ✅ Setup/Start pattern

### Not Yet Working

- ❌ Stack trace symbolization
- ❌ Process name resolution
- ❌ Output formats (flamegraph, pprof)
- ❌ Container/cgroup filtering
- ❌ Adaptive sampling

## Future Enhancements

### Immediate Priorities

- **Fix Stack Collection**: Read actual stack traces from BPF maps
- **Add Symbol Resolution**: Convert addresses to function names
- **Implement Missing APIs**: Add event enumeration functions
- **Process Enrichment**: Add process names and metadata

### Planned Features

- **Output Formats**: Flamegraph, pprof, JSON formats
- **Filtering**: PID, container, and CPU filtering
- **Continuous Profiling**: Long-running profile collection
- **Adaptive Sampling**: Adjust rate based on overhead
- **Multi-Event Profiling**: Simultaneous multiple event collection

### Performance Optimizations

- **Adaptive Sampling**: Frequency adjustment based on system load
- **Compression**: Ring buffer data compression
- **Batch Processing**: Efficient event batching

---

For implementation details, see the source code:

- Main implementation: `pkg/performance/collectors/profiler.go`
- Perf event helpers: `pkg/performance/collectors/profiler_helpers.go`
- Event enumeration: `pkg/performance/collectors/profiler_perf_events.go`
- eBPF program: `ebpf/src/profiler.bpf.c`
