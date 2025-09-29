# Cgroup CPU Collector

## Overview

The Cgroup CPU Collector monitors container CPU usage and throttling by reading metrics directly from the Linux cgroup filesystem. This collector provides container-level CPU metrics without requiring runtime API access.

- **MetricType**: `MetricTypeCgroupCPU` ("cgroup_cpu")
- **Source**: `/sys/fs/cgroup/cpu` (v1) or `/sys/fs/cgroup/*.slice/cpu.stat` (v2)
- **Collection Mode**: Point collection
- **Data Type**: `[]CgroupCPUStats`

## Key Features

- **Container Discovery**: Automatically discovers all running containers
- **Runtime Agnostic**: Works with Docker, containerd, CRI-O, and Podman
- **Zero Configuration**: No runtime API access required
- **Throttling Detection**: Identifies CPU-throttled containers

## Collected Metrics

### Core CPU Metrics

| Metric | Type | Description |
|--------|------|-------------|
| `UsageNanos` | uint64 | Total CPU time consumed in nanoseconds |
| `UsagePercent` | float64 | CPU usage as percentage of limit |
| `UserTime` | uint64 | CPU time in user mode |
| `SystemTime` | uint64 | CPU time in kernel mode |

### Throttling Metrics

| Metric | Type | Description |
|--------|------|-------------|
| `NrPeriods` | uint64 | Total enforcement periods |
| `NrThrottled` | uint64 | Periods when throttled |
| `ThrottledTime` | uint64 | Total throttled time (ns) |
| `ThrottlePercent` | float64 | Percentage of periods throttled |

### CPU Limits

| Metric | Type | Description |
|--------|------|-------------|
| `CpuShares` | uint64 | Relative CPU weight |
| `CpuQuotaUs` | int64 | CPU quota per period (μs) |
| `CpuPeriodUs` | uint64 | Period length (μs) |
| `CpusetCpus` | string | Assigned CPU cores |

## Configuration

The collector is configured through the Performance Manager:

```yaml
performance:
  collectors:
    cgroup_cpu:
      enabled: true
      interval: 10s
      # Optional: filter specific containers
      container_filter:
        include_patterns:
          - "prod-*"
        exclude_patterns:
          - "*-test"
```

## Container Identification

Each metric includes container identification:

```go
type CgroupCPUStats struct {
    ContainerID   string  // Full container ID
    ContainerName string  // Container name if available
    Runtime       string  // Detected runtime (docker, containerd, etc.)
    CgroupPath    string  // Full cgroup path
    
    // CPU metrics...
}
```

## Use Cases

### 1. CPU Throttling Detection

Identify containers being throttled:

```go
if stats.ThrottlePercent > 5.0 {
    // Container is being throttled >5% of the time
    // Consider increasing CPU limits
}
```

### 2. Resource Optimization

Find over-provisioned containers:

```go
if stats.UsagePercent < 10.0 && stats.CpuQuotaUs > 0 {
    // Container using <10% of its CPU limit
    // Consider reducing allocation
}
```

### 3. Performance Monitoring

Track container CPU efficiency:

```go
efficiency := float64(stats.UserTime) / float64(stats.UserTime + stats.SystemTime)
// High system time might indicate I/O wait or kernel overhead
```

## Cgroup v1 vs v2 Differences

### Cgroup v1

- **Path**: `/sys/fs/cgroup/cpu/<runtime>/<container_id>/`
- **Files**: `cpu.stat`, `cpu.shares`, `cpu.cfs_quota_us`
- **Structure**: Separate hierarchies per controller

### Cgroup v2

- **Path**: `/sys/fs/cgroup/<slice>/<scope>/`
- **Files**: `cpu.stat`, `cpu.max`, `cpu.weight`
- **Structure**: Unified hierarchy

The collector automatically detects and handles both versions.

## Platform Requirements

- **Operating System**: Linux only
- **Kernel Version**: 2.6.24+ (cgroup support)
- **Permissions**: Read access to `/sys/fs/cgroup`
- **Container Runtimes**: Docker, containerd, CRI-O, Podman

## Performance Impact

- **Collection Time**: <10ms per container
- **Memory Usage**: ~1KB per container
- **CPU Overhead**: <0.1% for 100 containers

## Troubleshooting

### No Metrics Collected

1. Verify cgroup mount:

   ```bash
   mount | grep cgroup
   ls -la /sys/fs/cgroup/
   ```

2. Check permissions:

   ```bash
   ls -la /sys/fs/cgroup/cpu/
   ```

3. Verify containers running:

   ```bash
   docker ps  # or crictl ps
   ```

### Incorrect Throttling Metrics

1. Check CPU limits are set:

   ```bash
   docker inspect <container> | grep -i cpu
   ```

2. Verify quota/period values:

   ```bash
   cat /sys/fs/cgroup/cpu/docker/<container_id>/cpu.cfs_quota_us
   cat /sys/fs/cgroup/cpu/docker/<container_id>/cpu.cfs_period_us
   ```

### Missing Container Names

Container names are extracted from cgroup paths when possible. If unavailable:

- Docker: Names usually embedded in systemd scope names
- Kubernetes: Pod/container names in cgroup path
- Raw containerd: May only have container ID

## Example Output

```json
{
  "MetricType": "cgroup_cpu",
  "Timestamp": "2024-01-15T10:30:00Z",
  "Data": [
    {
      "ContainerID": "abc123def456...",
      "ContainerName": "web-server",
      "Runtime": "docker",
      "UsageNanos": 150000000000,
      "UsagePercent": 75.5,
      "NrThrottled": 1250,
      "NrPeriods": 10000,
      "ThrottlePercent": 12.5,
      "ThrottledTime": 125000000000,
      "CpuQuotaUs": 200000,
      "CpuPeriodUs": 100000,
      "CpuShares": 1024
    }
  ]
}
```

## Implementation Details

- **Source**: [`pkg/performance/collectors/cgroup_cpu.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_cpu.go)
- **Types**: [`pkg/performance/types.go#L846-L868`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L846-L868)
- **Tests**: [`pkg/performance/collectors/cgroup_cpu_test.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_cpu_test.go)

## Related Documentation

- [Container Monitoring Guide](Container-Monitoring) - Comprehensive container monitoring
- [Cgroup Memory Collector](Cgroup-Memory-Collector) - Memory metrics companion
- [Cgroup Overview](Cgroup) - Cgroup collectors documentation
- [Performance Collectors](Performance-Collectors) - All collectors overview

## Next Steps

1. Configure CPU limits for all production containers
2. Set up alerts for throttling > 10%
3. Monitor CPU efficiency metrics
4. Correlate with application performance metrics
