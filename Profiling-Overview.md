# Profiling Overview

## What is Profiling?

Profiling provides function-level resource utilization analysis through eBPF-based sampling of running processes. Fundamentally, it aids in answering the question **"what codepath consumed what resource?"**

The linux kernel provides a huge amount of data around resource utilization and the process and cgroup (container) levels, but we need to dive into profiling if we want to talk about how functions chew stuff up.

With this is mind, it's important to understand what the data of a profiler run actually **IS**. Essentialy it looks something like this

```
{
  process_id: int32,
  stack_addresses: int64[]
  event_type: string
  event_count: int64
}[]
```

This is simplified but it tells us what process was running, the current stack (indicating a unique spot in code execution), and how much of what resouces was consumed. A typical example woule be something like a type of "cpu-cycles" and a count of "40,000,000"

## Perf Events Support

Perf Events are the triggers for capturing a stacktrace in a profile and are provided to us by the linux kernel. there are software events that correspond to regular events in the internals of how the kernel runs and scehdules processes, and there are hardware events that correspond to timing hardware in the actual CPU. Their avalability and variety varies based on the make of CPU that you are running, but there are may that are very common. A profiler is always configured to run with an associated sample rate of N so the sampling function will run every Nth event instance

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

Software events work everywhere but generally provide less precision than hardware events.

## Profiling vs Existing Collectors

| Aspect | System Collectors | Profiling |
|--------|------------------|-----------|
| **Granularity** | System/Container level | Function/Line level |
| **Data Source** | `/proc`, `/sys` counters | perf_event sampling |
| **Collection Method** | Periodic polling (10-60s) | High-frequency sampling (10-100ms) |
| **Metrics** | Total CPU %, memory usage, TCP Stats | CPU time per function, call stacks |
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
    │ perf_event   │──samples─────▶│ eBPF Program │──events──────▶│ Ring Buffer  │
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
    Overlook Platform                                             ┌──────▼───────┐
    ┌──────────────┐               ┌──────────────┐               │ OTLP Wrapper │
    │ S3 Storage   │◀──30s─────────│ Intake API   │◀──gRPC:8080───│ (Original    │
    │ (gzip pprof) │   aggregation │ (3 endpoints)│               │  Payload)    │
    │              │               │              │               │              │
    │ ┌──────────┐ │               └──────────────┘               └──────────────┘
    │ │CloudInv  │ │
    │ │ Metadata │ │
    │ └──────────┘ │
    └──────────────┘
```

### OTLP Export Strategy

OTLP is a draft spec that outlines a way of "streaming" a profile in many small pieces off of a host. The alternative would be to aggregate a sample on the host itself which would potentially require us to maintain large amounts of state on customer machines running profiles. This is what Datadog expects one to do.

**OLTP OriginalPayload Approach:**

Instead of converting the entire pprof profile to OTLP structures (locations, functions, samples), the System Agent:

1. Collects stack traces via eBPF
2. Transforms to standard pprof binary format
3. **Wraps the pprof bytes** in OTLP `ExportProfilesServiceRequest`
4. Sets `OriginalPayloadFormat: "pprof"`
5. Sends compressed pprof in `OriginalPayload` field

Using this approach further diminishes the work we need to do on customer systems.

## Use Cases and Workflows

### Typical Investigation Workflow

1. **Alert** (from collectors): "Container X using 80% CPU"
2. **Enable Profiling**: Target specific container/process
3. **Collect Data**: 30-60 second profile window
4. **Analyze**: Generate flame graph, identify hot functions
5. **Optimize**: Fix inefficient code, algorithms
6. **Verify**: Re-profile to confirm improvement

### Regression Analysis Workflow

Comparing baseline and regressed profiles helps identify performance degradations introduced by code changes, new dependencies, or configuration updates.

**1. Establish Baseline Profile**

Before making changes, capture a profile under normal operating conditions:

```bash
# Retrieve baseline profile from S3
aws s3 cp s3://profiles/tenant/host/cpu/baseline-timestamp.pb.gz baseline.pb.gz
gunzip baseline.pb.gz

# Or capture directly during baseline deployment
# Profile captured automatically every 30s and aggregated at intake
```

**2. Deploy Change and Capture Regressed Profile**

After deploying the suspected regression (new code, dependency update, config change):

```bash
# Wait for steady state (5-10 minutes)
# Retrieve profile from same time window and load conditions
aws s3 cp s3://profiles/tenant/host/cpu/regressed-timestamp.pb.gz regressed.pb.gz
gunzip regressed.pb.gz
```

**3. Compare Profiles Using pprof Diff**

```bash
# Generate comparative flame graph
go tool pprof -http=:8080 -diff_base=baseline.pb regressed.pb

# Text-based comparison (top functions by delta)
go tool pprof -base=baseline.pb -top regressed.pb

# Focus on specific function
go tool pprof -base=baseline.pb -list=mypackage.SuspectFunction regressed.pb
```

**4. Interpret the Comparison**

Look for:

- **New hot functions**: Functions consuming significant CPU that weren't in baseline
  - Example: `json.Marshal` now appears with 15% samples (was <1%)
  - Indicates new serialization bottleneck

- **Increased sample counts**: Functions consuming more resources than baseline
  - Example: `database.Query` increased from 5% to 25%
  - May indicate N+1 queries or missing indexes

- **Call path changes**: Same function but different callers
  - Example: `http.Write` called from new middleware layer
  - Suggests architectural change with overhead

- **Shifted distribution**: Overall resource consumption pattern changed
  - Example: User code dropped from 60% to 40%, runtime GC increased to 30%
  - Indicates memory pressure or allocation regression

**5. Example Regression Scenario**

```
Baseline Profile (v1.2.3):
  Total samples: 10,000
  - myapp.ProcessRequest: 3,000 samples (30%)
  - encoding/json.Marshal: 100 samples (1%)
  - database.Query: 500 samples (5%)

Regressed Profile (v1.2.4):
  Total samples: 10,000
  - myapp.ProcessRequest: 3,200 samples (32%)
    ↳ encoding/json.Marshal: 1,500 samples (15%)  ← NEW HOTSPOT
  - database.Query: 500 samples (5%)

Analysis:
  ProcessRequest increased by 2%, but json.Marshal jumped from 1% to 15%.
  This indicates a new serialization bottleneck within ProcessRequest.

Investigation:
  Code change in v1.2.4 added JSON logging on every request.

Resolution:
  Move to structured logging with conditional verbosity.
```

**6. Continuous Regression Monitoring**

For production deployments:

- **Automated baselines**: Capture profiles from stable releases (tagged in S3)
- **Post-deployment comparison**: Compare new deployment profiles against baseline
- **Threshold alerts**: Alert if key functions exceed baseline by >20%
- **Historical trends**: Track function-level CPU consumption across versions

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

