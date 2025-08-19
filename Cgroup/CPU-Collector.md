# Cgroup CPU Collector

The Cgroup CPU Collector monitors CPU usage and throttling for containers by reading metrics from the Linux cgroup filesystem.

## Overview

- **Metric Type**: `cgroup_cpu`
- **Data Type**: `[]CgroupCPUStats`
- **Collection Mode**: Point collection (periodic snapshots)
- **Supported Platforms**: Linux only
- **Minimum Kernel**: 2.6.24 (when cgroups were introduced)

## Metrics Collected

### CPU Usage Metrics

| Field | Type | Description |
|-------|------|-------------|
| `UsageNanos` | uint64 | Total CPU time consumed in nanoseconds |
| `UsagePercent` | float64 | Calculated CPU usage percentage |

### CPU Throttling Metrics

| Field | Type | Description |
|-------|------|-------------|
| `NrPeriods` | uint64 | Number of enforcement periods |
| `NrThrottled` | uint64 | Number of times the container was throttled |
| `ThrottledTime` | uint64 | Total time throttled in nanoseconds |
| `ThrottlePercent` | float64 | Percentage of periods that experienced throttling |

### CPU Limit Configuration

| Field | Type | Description |
|-------|------|-------------|
| `CpuShares` | uint64 | Relative CPU weight (default: 1024) |
| `CpuQuotaUs` | int64 | CPU quota in microseconds per period (-1 = unlimited) |
| `CpuPeriodUs` | uint64 | Period length in microseconds (default: 100000) |

### Container Identification

| Field | Type | Description |
|-------|------|-------------|
| `ContainerID` | string | Container ID (typically 64-char hex for Docker) |
| `ContainerName` | string | Container name if available |
| `CgroupPath` | string | Full cgroup path for this container |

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
- Reads from separate controllers: `/sys/fs/cgroup/cpu/` and `/sys/fs/cgroup/cpuacct/`
- Files used:
  - `cpu.stat` - Throttling statistics
  - `cpu.shares` - CPU shares
  - `cpu.cfs_quota_us` - CPU quota
  - `cpu.cfs_period_us` - CPU period
  - `cpuacct.usage` - Total CPU usage

### Cgroup v2
- Reads from unified hierarchy: `/sys/fs/cgroup/`
- Files used:
  - `cpu.stat` - Usage and throttling statistics
  - `cpu.max` - Quota and period
  - `cpu.weight` - CPU weight (converted to shares)

## Container Discovery

The collector automatically discovers containers from various runtimes:

1. **Docker**: `/sys/fs/cgroup/cpu/docker/<container_id>`
2. **containerd**: `/sys/fs/cgroup/cpu/containerd/<container_id>`
3. **CRI-O**: `/sys/fs/cgroup/cpu/crio/<container_id>`
4. **Kubernetes**: `/sys/fs/cgroup/kubepods.slice/.../<container_id>`
5. **systemd**: `/sys/fs/cgroup/cpu/system.slice/docker-<container_id>.scope`

## Use Cases

### CPU Throttling Detection
Identify containers that are being throttled due to CPU limits:
```go
if stats.ThrottlePercent > 5.0 {
    // Container is being throttled more than 5% of the time
    // Consider increasing CPU limits
}
```

### Resource Utilization
Monitor actual CPU usage vs allocated resources:
```go
// Calculate CPU cores used
cpuCores := float64(stats.UsageNanos) / float64(time.Second) / float64(runtime.NumCPU())
```

### Noisy Neighbor Detection
Find containers consuming excessive CPU:
```go
// High CPU usage with no throttling may indicate over-provisioning
if stats.UsagePercent > 80 && stats.ThrottlePercent < 1 {
    // Container may have more CPU than needed
}
```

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

### Docker
```bash
docker run -v /sys/fs/cgroup:/host/sys/fs/cgroup:ro \
           -e HOST_CGROUP=/host/sys/fs/cgroup \
           antimetal/agent
```

## Troubleshooting

### No Containers Found
- Verify cgroup mount: `mount | grep cgroup`
- Check container runtime: `docker ps` or `crictl ps`
- Ensure proper permissions to read cgroup files

### Missing Metrics
- Some containers may not have CPU limits set
- Cgroup v2 systems may have different file locations
- Check collector logs for file read errors

### High Throttling
- Review container CPU limits vs actual usage
- Consider increasing `cpu.cfs_quota_us` or Kubernetes `resources.limits.cpu`
- Monitor during peak load periods

## Related Collectors
- [Cgroup Memory Collector](Cgroup-Memory-Collector.md) - Memory metrics for containers
- [CPU Collector](CPU-Collector.md) - Host CPU metrics
- [Process Collector](Process-Collector.md) - Individual process metrics