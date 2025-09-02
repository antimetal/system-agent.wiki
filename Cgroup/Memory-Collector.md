# Cgroup Memory Collector

The Cgroup Memory Collector monitors memory usage, limits, and pressure for containers by reading metrics from the Linux cgroup filesystem.

**Source Code:** [`pkg/performance/collectors/cgroup_memory.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_memory.go)

## Overview

- **Metric Type**: `cgroup_memory`
- **Data Type**: [`[]CgroupMemoryStats`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L871-L902)
- **Collection Mode**: Point collection (periodic snapshots)
- **Supported Platforms**: Linux only
- **Minimum Kernel**: 2.6.24 (when cgroups were introduced)

## Metrics Collected

### Memory Usage Metrics

| Field | Type | Description |
|-------|------|-------------|
| `RSS` | uint64 | Resident Set Size - active process memory |
| `Cache` | uint64 | Page cache memory |
| `MappedFile` | uint64 | Memory mapped files |
| `Swap` | uint64 | Swap usage |
| `UsageBytes` | uint64 | Total current memory usage |

### Memory Breakdown

| Field | Type | Description |
|-------|------|-------------|
| `ActiveAnon` | uint64 | Active anonymous pages (cannot be swapped) |
| `InactiveAnon` | uint64 | Inactive anonymous pages (swap candidates) |
| `ActiveFile` | uint64 | Active file-backed pages |
| `InactiveFile` | uint64 | Inactive file-backed pages (eviction candidates) |

### Memory Limits and Pressure

| Field | Type | Description |
|-------|------|-------------|
| `LimitBytes` | uint64 | Memory limit in bytes |
| `MaxUsageBytes` | uint64 | Peak memory usage (high water mark) |
| `FailCount` | uint64 | Number of times memory limit was hit |
| `OOMKillCount` | uint64 | Number of OOM kills |
| `UnderOOM` | bool | Currently experiencing OOM condition |

### Calculated Metrics

| Field | Type | Description |
|-------|------|-------------|
| `UsagePercent` | float64 | Memory usage as percentage of limit |
| `CachePercent` | float64 | Cache as percentage of total usage |

### Container Identification

| Field | Type | Description |
|-------|------|-------------|
| `ContainerID` | string | Container ID |
| `ContainerName` | string | Container name if available |
| `CgroupPath` | string | Full cgroup path |

## Configuration

The collector requires access to the host's cgroup filesystem.

Configuration is handled via environment variables:

- `HOST_SYS`: Path to the host's /sys directory (default: `/sys`)

## Cgroup Support

### Cgroup v1

- Reads from: `/sys/fs/cgroup/memory/`
- Files used:
  - `memory.stat` - Detailed memory statistics
  - `memory.usage_in_bytes` - Current usage
  - `memory.limit_in_bytes` - Memory limit
  - `memory.max_usage_in_bytes` - Peak usage
  - `memory.failcnt` - Limit hit counter
  - `memory.oom_control` - OOM kill information

### Cgroup v2

- Reads from unified hierarchy: `/sys/fs/cgroup/`
- Files used:
  - `memory.stat` - Memory statistics (different format)
  - `memory.current` - Current usage
  - `memory.max` - Memory limit
  - `memory.peak` - Peak usage (kernel 5.19+)
  - `memory.events` - Pressure and OOM events

## Memory Pressure Detection

The collector identifies memory pressure through several indicators:

1. **Usage Percentage**: `UsagePercent > 80` indicates high memory usage
2. **Fail Count**: Increasing `FailCount` shows memory limit pressure
3. **Swap Activity**: Non-zero `Swap` indicates memory pressure
4. **OOM Risk**: `UnderOOM` or increasing `OOMKillCount`

## Use Cases

### Memory Leak Detection

Monitor memory growth over time:

**Detection Algorithm:**

1. Compare current usage with previous samples
2. If memory grows by >10% between samples, investigate potential leak
3. Distinguish between legitimate growth and unbounded leaks by tracking trends

### Right-sizing Containers

Analyze memory utilization:

**Analysis Approach:**

- Containers using <50% of limit with zero fail counts may be over-provisioned
- Containers frequently hitting limits need more memory
- Monitor peak usage (MaxUsageBytes) for accurate sizing

### OOM Prevention

Proactive alerting before OOM:

**Warning Signals:**

- Memory usage exceeding 90% of limit
- Increasing fail count indicates memory pressure
- Swap usage in containers suggests impending OOM
- Monitor trends to predict OOM before it occurs

## Understanding Memory Metrics

### RSS vs Cache

- **RSS**: Memory that cannot be reclaimed without swapping
- **Cache**: Can be reclaimed under pressure
- Total Usage = RSS + Cache + other categories

### Active vs Inactive

- **Active**: Recently accessed pages
- **Inactive**: Candidates for reclamation
- Kernel moves pages between these states

### Memory Limit Values

- `9223372036854771712`: Default "unlimited" value in cgroup v1
- `max`: Unlimited in cgroup v2
- Actual limits are typically much smaller

## Deployment

### Kubernetes DaemonSet

The agent must be deployed with:

- **Volume mount**: Host's `/sys` directory mounted read-only
- **Environment variable**: `HOST_SYS` pointing to the mounted path
- **Security context**: Read access to cgroup files (typically world-readable)

## Troubleshooting

### Inaccurate Memory Usage

- Cache is included in usage but can be reclaimed
- Check RSS for "real" memory pressure
- Some applications (databases) use cache heavily

### Missing OOM Information

- OOM kills may be logged in kernel logs
- Check system logs for OOM killer messages
- Container runtime may restart containers after OOM

### Memory Limits Not Enforced

- Verify cgroup memory controller is enabled
- Check that swap accounting is enabled in kernel parameters
- Some systems disable memory limits by default

## Best Practices

1. **Set Appropriate Limits**: Avoid both under and over-provisioning
2. **Monitor Trends**: Watch for gradual memory growth
3. **Alert on Pressure**: Use FailCount as early warning
4. **Consider Workload**: Database and cache workloads need different strategies
5. **Test Under Load**: Memory behavior changes with load

## Related Collectors

- [Cgroup CPU Collector](Cgroup-CPU-Collector.md) - CPU metrics for containers
- [Memory Collector](Memory-Collector.md) - Host memory metrics
- [Process Collector](Process-Collector.md) - Per-process memory usage
