# Cgroup Memory Collector

## Overview

The Cgroup Memory Collector monitors container memory usage, limits, and pressure by reading metrics directly from the Linux cgroup filesystem. This collector provides detailed memory statistics for containers without requiring runtime API access.

- **MetricType**: `MetricTypeCgroupMemory` ("cgroup_memory")
- **Source**: `/sys/fs/cgroup/memory` (v1) or `/sys/fs/cgroup/*.slice/memory.*` (v2)
- **Collection Mode**: Point collection
- **Data Type**: `[]CgroupMemoryStats`

## Key Features

- **Comprehensive Metrics**: RSS, cache, swap, and detailed memory breakdown
- **OOM Detection**: Tracks OOM kills and memory pressure
- **Limit Monitoring**: Reports usage against configured limits
- **Runtime Agnostic**: Works with all container runtimes

## Collected Metrics

### Memory Usage

| Metric | Type | Description |
|--------|------|-------------|
| `RSS` | uint64 | Resident Set Size (active memory) |
| `Cache` | uint64 | Page cache memory |
| `MappedFile` | uint64 | Memory-mapped files |
| `Swap` | uint64 | Swap usage (if enabled) |
| `UsageBytes` | uint64 | Total current memory usage |
| `WorkingSet` | uint64 | Working set size (RSS + Cache) |

### Memory Breakdown

| Metric | Type | Description |
|--------|------|-------------|
| `ActiveAnon` | uint64 | Active anonymous pages |
| `InactiveAnon` | uint64 | Inactive anonymous pages |
| `ActiveFile` | uint64 | Active file-backed pages |
| `InactiveFile` | uint64 | Inactive file-backed pages |
| `Unevictable` | uint64 | Unevictable memory pages |

### Memory Limits & Pressure

| Metric | Type | Description |
|--------|------|-------------|
| `LimitBytes` | uint64 | Memory limit in bytes |
| `MaxUsageBytes` | uint64 | Peak memory usage |
| `FailCount` | uint64 | Times limit was hit |
| `OOMKillCount` | uint64 | Number of OOM kills |
| `UnderOOM` | bool | Currently under OOM |
| `UsagePercent` | float64 | Usage as % of limit |

### Page Fault Statistics

| Metric | Type | Description |
|--------|------|-------------|
| `Pgfault` | uint64 | Minor page faults |
| `Pgmajfault` | uint64 | Major page faults |
| `PgfaultRate` | float64 | Page faults per second |

## Configuration

Configure through the Performance Manager:

```yaml
performance:
  collectors:
    cgroup_memory:
      enabled: true
      interval: 10s
      # Include swap metrics
      include_swap: true
      # Track page fault rates
      calculate_rates: true
      # Optional: filter containers
      container_filter:
        include_patterns:
          - "prod-*"
```

## Container Identification

Each metric includes container context:

```go
type CgroupMemoryStats struct {
    ContainerID   string  // Full container ID
    ContainerName string  // Container name if available
    Runtime       string  // Detected runtime
    CgroupPath    string  // Full cgroup path
    
    // Memory metrics...
}
```

## Use Cases

### 1. OOM Risk Detection

Identify containers at risk of OOM:

```go
if stats.UsagePercent > 90.0 {
    // High memory pressure - OOM risk
    alert("Container %s at %f%% memory", 
          stats.ContainerName, stats.UsagePercent)
}

if stats.FailCount > 0 {
    // Container has hit memory limit
    // OOM kill may be imminent
}
```

### 2. Memory Leak Detection

Track memory growth over time:

```go
// Compare current vs previous collection
growth := current.RSS - previous.RSS
growthRate := float64(growth) / collectionInterval.Seconds()

if growthRate > threshold {
    // Potential memory leak detected
}
```

### 3. Cache Efficiency Analysis

Analyze memory cache usage:

```go
cacheRatio := float64(stats.Cache) / float64(stats.UsageBytes)
if cacheRatio > 0.5 {
    // Over 50% of memory is cache
    // Could reduce memory limit
}
```

### 4. Swap Usage Monitoring

Monitor swap activity:

```go
if stats.Swap > 0 {
    // Container is using swap
    // Performance may be degraded
    swapPercent := float64(stats.Swap) / float64(stats.LimitBytes) * 100
    warn("Container using %.2f%% swap", swapPercent)
}
```

## Memory Calculation Details

### Working Set Calculation

Working set is the amount of memory that cannot be reclaimed:

```text
WorkingSet = RSS + ActiveFile
```

This represents memory actively used by the container.

### Usage Percentage

Calculated against the effective limit:

```go
if stats.LimitBytes > 0 && stats.LimitBytes < hostMemory {
    UsagePercent = (UsageBytes / LimitBytes) * 100
} else {
    UsagePercent = (UsageBytes / hostMemory) * 100
}
```

## Cgroup v1 vs v2 Differences

### Cgroup v1

- **Path**: `/sys/fs/cgroup/memory/<runtime>/<container_id>/`
- **Files**:
  - `memory.stat` - Detailed statistics
  - `memory.usage_in_bytes` - Current usage
  - `memory.limit_in_bytes` - Memory limit
  - `memory.failcnt` - Limit hit count

### Cgroup v2

- **Path**: `/sys/fs/cgroup/<slice>/<scope>/`
- **Files**:
  - `memory.current` - Current usage
  - `memory.max` - Memory limit
  - `memory.stat` - Detailed statistics
  - `memory.events` - OOM events

## Platform Requirements

- **Operating System**: Linux only
- **Kernel Version**:
  - 2.6.24+ for basic cgroup support
  - 3.10+ for memory.stat details
  - 4.5+ for cgroup v2
- **Permissions**: Read access to `/sys/fs/cgroup`
- **Memory Accounting**: Must be enabled in kernel

## Performance Impact

- **Collection Time**: <5ms per container
- **Memory Usage**: ~2KB per container
- **CPU Overhead**: Negligible

## Troubleshooting

### No Memory Metrics

1. Check cgroup memory controller:

   ```bash
   cat /proc/cgroups | grep memory
   mount | grep cgroup | grep memory
   ```

2. Verify memory accounting enabled:

   ```bash
   cat /sys/fs/cgroup/memory/memory.use_hierarchy
   ```

3. Check container has limits:

   ```bash
   docker inspect <container> | grep -i memory
   ```

### Incorrect Usage Values

1. Verify reading correct files:

   ```bash
   # Cgroup v1
   cat /sys/fs/cgroup/memory/docker/<id>/memory.usage_in_bytes
   
   # Cgroup v2
   cat /sys/fs/cgroup/system.slice/docker-<id>.scope/memory.current
   ```

2. Check for cache inclusion:

   ```bash
   cat /sys/fs/cgroup/memory/docker/<id>/memory.stat | grep cache
   ```

### Missing OOM Information

OOM kills may not be tracked if:

- Kernel doesn't support memory.oom_control
- Container restarted after OOM
- Events not properly propagated

Check kernel logs:

```bash
dmesg | grep -i "killed process"
journalctl -u docker | grep OOM
```

## Example Output

```json
{
  "MetricType": "cgroup_memory",
  "Timestamp": "2024-01-15T10:30:00Z",
  "Data": [
    {
      "ContainerID": "abc123def456...",
      "ContainerName": "database",
      "Runtime": "docker",
      "RSS": 1073741824,
      "Cache": 268435456,
      "UsageBytes": 1342177280,
      "LimitBytes": 2147483648,
      "UsagePercent": 62.5,
      "WorkingSet": 1073741824,
      "Swap": 0,
      "MaxUsageBytes": 1610612736,
      "FailCount": 0,
      "OOMKillCount": 0,
      "UnderOOM": false,
      "ActiveAnon": 1073741824,
      "InactiveAnon": 0,
      "ActiveFile": 134217728,
      "InactiveFile": 134217728,
      "Pgfault": 1000000,
      "Pgmajfault": 100
    }
  ]
}
```

## Best Practices

### 1. Set Appropriate Limits

Always set memory limits for containers:

```yaml
# Docker Compose
services:
  app:
    mem_limit: 512m
    mem_reservation: 256m

# Kubernetes
resources:
  limits:
    memory: "512Mi"
  requests:
    memory: "256Mi"
```

### 2. Monitor Key Metrics

Focus on these critical metrics:

- `UsagePercent` > 80% - Memory pressure
- `FailCount` > 0 - Hitting limits
- `Swap` > 0 - Performance degradation
- `OOMKillCount` > 0 - Stability issues

### 3. Calculate Trends

Track memory growth rate:

```go
// Store historical data
history := []MemorySnapshot{}

// Calculate growth trend
growth := calculateLinearRegression(history)
if growth.Slope > threshold {
    // Memory leak suspected
}
```

### 4. Correlate with Application Metrics

Combine with application-level metrics:

- Request rate vs memory usage
- Cache hit rate vs cache size
- GC frequency vs heap size

## Implementation Details

- **Source**: [`pkg/performance/collectors/cgroup_memory.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_memory.go)
- **Types**: [`pkg/performance/types.go#L871-L902`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L871-L902)
- **Tests**: [`pkg/performance/collectors/cgroup_memory_test.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_memory_test.go)

## Related Documentation

- [Container Monitoring Guide](Container-Monitoring) - Comprehensive container monitoring
- [Cgroup CPU Collector](Cgroup-CPU-Collector) - CPU metrics companion
- [Memory Collector](Memory-Collector) - System-wide memory metrics
- [Cgroup Overview](Cgroup) - Cgroup collectors documentation
- [Performance Collectors](Performance-Collectors) - All collectors overview

## Next Steps

1. Set memory limits for all containers
2. Configure alerts for high memory usage (>80%)
3. Set up OOM kill notifications
4. Implement memory leak detection
5. Create memory usage dashboards
