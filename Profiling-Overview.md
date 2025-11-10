# Profiling Overview

## What is Profiling?

Profiling provides function-level CPU usage analysis through eBPF-based sampling of running processes. Unlike system-level collectors that show overall resource consumption, profiling reveals exactly which functions and code paths consume CPU time. The System Agent's profiling capability combines kernel perf_event infrastructure with eBPF programs to capture stack traces at regular intervals, building a complete picture of application performance with minimal overhead.

The profiling system moves analysis from "what's happening" (collectors show high CPU usage) to "why it's happening" (profiling shows which functions cause it). This insight enables precise optimization by identifying hot functions, inefficient algorithms, and unexpected code paths in production environments.

Key technology stack: Linux perf_event subsystem for hardware/software sampling events, eBPF programs for efficient in-kernel stack trace collection, ring buffers for zero-copy data transfer to userspace, and OTLP (OpenTelemetry Protocol) for standardized profile export.

## Profiling vs Existing Collectors

| Aspect | System Collectors | Profiling |
|--------|------------------|-----------|
| **Granularity** | System/Container level | Function/Line level |
| **Data Source** | `/proc`, `/sys` counters | perf_event sampling |
| **Collection Method** | Periodic polling (10-60s) | High-frequency sampling (10-100ms) |
| **Metrics** | Total CPU %, memory usage | CPU time per function, call stacks |
| **Data Volume** | ~100 metrics/min | ~1000 samples/sec |
| **CPU Overhead** | < 0.1% | 1-2% |
| **Memory Usage** | ~100KB | ~9MB (8MB ring buffer) |
| **Use Cases** | Monitoring, alerting | Optimization, debugging |
| **Output Format** | Time series metrics | pprof profiles, flame graphs |

The two approaches are complementary: collectors provide continuous monitoring to detect problems, while profiling provides deep analysis to solve them.

## Technical Architecture

```
    Linux Kernel                    eBPF Subsystem                  System Agent
    ┌──────────────┐               ┌──────────────┐               ┌──────────────┐
    │ perf_event   │──samples──────▶│ eBPF Program │──events──────▶│ Ring Buffer  │
    │ (HW/SW PMU)  │               │ (profiler.c) │               │   (8MB)      │
    └──────────────┘               └──────────────┘               └──────┬───────┘
                                                                          │
                                   ┌──────────────┐               ┌──────▼───────┐
                                   │ Stack Maps   │◀──lookups─────│ Collector    │
                                   │ (64 frames)  │               │ (Go)         │
                                   └──────────────┘               └──────┬───────┘
                                                                          │
                                                                   ┌──────▼───────┐
                                                                   │ pprof        │
                                                                   │ Transformer  │
                                                                   └──────┬───────┘
                                                                          │
    Overlook Platform                                              ┌──────▼───────┐
    ┌──────────────┐               ┌──────────────┐               │ OTLP Wrapper │
    │ S3 Storage   │◀──30s──────────│ Intake API   │◀──gRPC:8080───│ (Original    │
    │ (gzip pprof) │    aggregation │ (3 endpoints)│               │  Payload)    │
    │              │               │              │               │              │
    │ ┌──────────┐ │               └──────────────┘               └──────────────┘
    │ │CloudInv  │ │
    │ │ Metadata │ │
    │ └──────────┘ │
    └──────────────┘
```

### Sample Data Structure

```go
// ProfileEvent - captured by eBPF, processed in userspace
type ProfileEvent struct {
    Timestamp       uint64  // nanoseconds since boot
    PID            int32   // process ID
    TID            int32   // thread ID
    UserStackID    int32   // references stack trace in BPF map
    KernelStackID  int32   // kernel stack trace ID
    CPU            uint32  // CPU where sample occurred
    Flags          uint32  // event metadata
}

// Stack trace (retrieved from BPF maps)
type StackTrace struct {
    Addresses [64]uint64  // up to 64 stack frames
}
```

### Key Parameters

- **Sampling Rate**: 99 Hz default (99 samples/second/CPU)
- **Ring Buffer**: 8MB per-CPU buffers for zero-loss collection
- **Aggregation Window**: 30 seconds before OTLP export
- **Stack Depth**: Maximum 64 frames captured
- **Overhead Target**: ~1-2% CPU, ~9MB memory total

### OTLP Export Strategy

The System Agent exports profiles using the **OriginalPayload approach** ([Issue #239](https://github.com/antimetal/system-agent/issues/239)), which is the **recommended method** for OTLP profiling integration:

**Three Transport Options:**

| Transport | Port | Protocol | Status |
|-----------|------|----------|--------|
| **OTLP gRPC** | 8080 | gRPC/HTTP2 + Protobuf | ✅ **RECOMMENDED** (Antimetal standard) |
| **OTLP HTTP** | 8081 | HTTP + Protobuf/JSON | ✅ For compatibility |
| **Raw pprof** | 8081 | HTTP + Binary | ✅ Simple uploads |

**OriginalPayload Approach:**

Instead of converting the entire pprof profile to OTLP structures (locations, functions, samples), the System Agent:

1. Collects stack traces via eBPF
2. Transforms to standard pprof binary format
3. **Wraps the pprof bytes** in OTLP `ExportProfilesServiceRequest`
4. Sets `OriginalPayloadFormat: "pprof"`
5. Sends compressed pprof in `OriginalPayload` field

**Benefits:**
- **Efficiency**: Preserves all pprof metadata without conversion overhead
- **Standard**: Uses industry-standard pprof format
- **Performance**: Minimal CPU/memory for export
- **Compatibility**: Works with all pprof analysis tools

**Resource Attributes** (used for aggregation at intake):
- `host.name` (REQUIRED) - Host identification
- `service.name` - Service name (e.g., "system-agent")
- `k8s.cluster.name` - Kubernetes cluster identification
- `k8s.namespace.name`, `k8s.pod.name` - Pod context

**Data Flow to Storage:**

1. System Agent exports profiles every 30 seconds via gRPC
2. Overlook Intake API receives and validates
3. Profiles aggregated by (tenant, host, profile_type) in 30-second windows
4. Merged profiles stored in S3: `profiles/<tenant>/<host>/<type>/<timestamp>.pb.gz`
5. CloudInventory metadata handles created with 30-day TTL

## Use Cases and Workflows

### Typical Investigation Workflow

1. **Alert** (from collectors): "Container X using 80% CPU"
2. **Enable Profiling**: Target specific container/process
3. **Collect Data**: 30-60 second profile window
4. **Analyze**: Generate flame graph, identify hot functions
5. **Optimize**: Fix inefficient code, algorithms
6. **Verify**: Re-profile to confirm improvement

### Key Use Cases

- **Hot Function Identification**: Find functions consuming most CPU time
- **Flame Graph Generation**: Visualize call stack distribution
- **Production Profiling**: Safe, low-overhead continuous profiling
- **Regression Detection**: Compare profiles across releases
- **Container Analysis**: Profile specific containers without host impact

### When to Use Each Tool

**Use Collectors when you need:**
- Continuous monitoring and alerting
- System-wide resource tracking
- Historical trend analysis
- Container resource limits monitoring
- Basic "is there a problem?" detection

**Use Profiling when you need:**
- Root cause analysis of high CPU usage
- Function-level optimization targets
- Understanding code execution patterns
- Debugging performance regressions
- Answering "why is this slow?"

## Implementation Status

### Completed Components ✅

- **OTLP Profiles Consumer** ([Issue #239](https://github.com/antimetal/system-agent/issues/239)):
  - gRPC transport (port 8080, **recommended**)
  - HTTP transport (port 8081, compatibility)
  - OriginalPayload wrapping with pprof format
  - Resource attributes (host.name, service.name, k8s.*)
  - Buffering with backpressure handling
  - Bearer token authentication support
  - Location: `internal/metrics/consumers/otlpprofiles/`

- **Profile Data Structures** ✅:
  - `ProfileEvent`: eBPF stack trace events
  - `ProfileStats`: Aggregated statistics
  - Maximum 64-frame stack traces
  - Location: `pkg/ebpf/profiler_types.go`

- **Event Infrastructure** ✅:
  - Ring buffer support (8MB)
  - High-throughput event streaming
  - Profile event routing through metrics pipeline

### In Progress ⚠️

- **eBPF Profiler Source**: CO-RE eBPF program implementation
  - Type definitions complete
  - Source code development in progress
  - See [Profiler Collector](Profiler-Collector) for details

- **ProfileCollectionConfig** ([Issue #235](https://github.com/antimetal/system-agent/issues/235)):
  - Protobuf-based configuration design
  - Hardware/software event selection
  - Runtime profiler lifecycle management

### Integration Testing

Per Issue #239 comments, the OTLP consumer has been:
- ✅ Tested with Overlook Intake Service
- ✅ Validated with both gRPC and HTTP transports
- ✅ Verified end-to-end: Agent → Intake → S3 → CloudInventory
- ✅ Confirmed 30-second aggregation windows
- ✅ Ready for production deployment

### Related Optimization Work

Performance optimization series (Issues #121-132):
- Memory allocation reduction
- CPU overhead minimization
- Target: < 2% CPU overhead for production profiling
- Issue #121 (11KB heap target) closed as moot - current footprint acceptable

## Perf Events Support

### Hardware Events (Bare Metal)

| Event | Description | Use Case |
|-------|-------------|----------|
| `cpu-cycles` | CPU clock cycles | General CPU profiling |
| `instructions` | Retired instructions | IPC analysis |
| `cache-misses` | L1/L2/L3 cache misses | Memory optimization |
| `branch-misses` | Branch mispredictions | Code flow optimization |

### Software Events (VMs/Containers)

| Event | Description | Use Case |
|-------|-------------|----------|
| `cpu-clock` | Software CPU timer | Virtualized profiling |
| `task-clock` | Task scheduling time | Thread analysis |
| `page-faults` | Memory page faults | Memory access patterns |
| `context-switches` | Thread context switches | Concurrency analysis |

Software events work everywhere but provide less precision than hardware PMU events.

## Related Documentation

- [Profiler Collector](Profiler-Collector) - Detailed eBPF profiler implementation
- [Performance Collectors](Performance-Collectors) - System-level metrics collection
- [eBPF Development](eBPF-Development) - eBPF programming guide
- [OpenTelemetry Integration](OpenTelemetry-Integration) - OTLP export details
- [Performance Analysis Methods](Performance-Analysis-Methods) - Analysis methodologies