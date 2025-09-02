# Cgroup CPU Collector

The Cgroup CPU Collector monitors CPU usage and throttling for containers by reading metrics from the Linux cgroup filesystem.

**Source Code:** [`pkg/performance/collectors/cgroup_cpu.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_cpu.go)

## Overview

- **Metric Type**: `cgroup_cpu`
- **Data Type**: [`[]CgroupCPUStats`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L846-L868)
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

The collector requires access to the host's cgroup filesystem, typically mounted at `/sys/fs/cgroup`.

Configuration is handled via environment variables:

- `HOST_SYS`: Path to the host's /sys directory (default: `/sys`)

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

**Algorithm:**

1. Check if throttle percentage exceeds threshold (e.g., 5%)
2. If throttled frequently, container may need higher CPU limits
3. Monitor trends over time to distinguish spikes from sustained throttling

### Resource Utilization

Monitor actual CPU usage vs allocated resources:

**Calculation:**

- CPU cores used = total usage nanoseconds / sampling period / nanoseconds per second
- Usage percentage = (actual usage / allocated quota) × 100

### Noisy Neighbor Detection

Find containers consuming excessive CPU:

**Detection Logic:**

- High CPU usage (>80%) with minimal throttling (<1%) suggests over-provisioning
- Containers consistently using less than 50% of quota may be over-allocated
- Compare usage patterns across containers to identify outliers

## Deployment

### Kubernetes DaemonSet

The agent must be deployed with:

- **Volume mount**: Host's `/sys` directory mounted read-only
- **Environment variable**: `HOST_SYS` pointing to the mounted path
- **Security context**: Read access to cgroup files (typically world-readable)

### Docker

When running in Docker:

- Mount the host's `/sys` directory as read-only
- Set the `HOST_SYS` environment variable to the mount point
- No special privileges required for reading cgroup statistics

## Troubleshooting

### No Containers Found

- Verify cgroup filesystems are properly mounted
- Check that containers are actually running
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
