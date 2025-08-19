# Cgroup Memory Collector

The Cgroup Memory Collector monitors memory usage, limits, and pressure for containers by reading metrics from the Linux cgroup filesystem.

## Overview

- **Metric Type**: `cgroup_memory`
- **Data Type**: `[]CgroupMemoryStats`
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

```go
config := performance.CollectionConfig{
    HostCgroupPath: "/sys/fs/cgroup", // Default path
}

// Or via environment variable
export HOST_CGROUP=/host/sys/fs/cgroup
```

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
```go
if current.UsageBytes > previous.UsageBytes * 1.1 {
    // 10% growth between samples may indicate a leak
}
```

### Right-sizing Containers
Analyze memory utilization:
```go
if stats.UsagePercent < 50 && stats.FailCount == 0 {
    // Container may be over-provisioned
}
```

### OOM Prevention
Proactive alerting before OOM:
```go
if stats.UsagePercent > 90 || stats.FailCount > previous.FailCount {
    // Container at risk of OOM
}
```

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
```yaml
spec:
  containers:
  - name: antimetal-agent
    volumeMounts:
    - name: cgroup
      mountPath: /host/sys/fs/cgroup
      readOnly: true
    env:
    - name: HOST_CGROUP
      value: /host/sys/fs/cgroup
  volumes:
  - name: cgroup
    hostPath:
      path: /sys/fs/cgroup
      type: Directory
```

## Troubleshooting

### Inaccurate Memory Usage
- Cache is included in usage but can be reclaimed
- Check RSS for "real" memory pressure
- Some applications (databases) use cache heavily

### Missing OOM Information
- OOM kills may be logged in kernel logs
- Check `dmesg` or `/var/log/kern.log`
- Container runtime may restart containers after OOM

### Memory Limits Not Enforced
- Verify cgroup memory controller is enabled
- Check for swap accounting: `swapaccount=1`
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