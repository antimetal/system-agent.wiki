# Container Monitoring Guide

## Overview

The Antimetal System Agent provides comprehensive container-level resource monitoring through direct cgroup filesystem access. This approach enables real-time tracking of CPU throttling, memory pressure, and resource contention across Docker, containerd, CRI-O, and Podman containers without requiring runtime API access.

## How Container Monitoring Works

### Architecture

The container monitoring system uses a filesystem-based approach that reads metrics directly from Linux cgroups. The [Container Manager](Container-Manager) coordinates the discovery and topology building while specialized collectors gather metrics:

```text
Container Runtime --> Cgroup Filesystem --> System Agent --> Metrics
     (Docker)         /sys/fs/cgroup/       Collectors      Platform
   (containerd)          ├── cpu/
     (CRI-O)            ├── memory/
    (Podman)            └── ...
```

**Implementation:**

- CPU Collector: [`pkg/performance/collectors/cgroup_cpu.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_cpu.go)
- Memory Collector: [`pkg/performance/collectors/cgroup_memory.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_memory.go)
- Container Discovery: [`pkg/containers/discovery.go`](https://github.com/antimetal/system-agent/blob/c0854b894e64025481f8ead8ef28d8d60ec148d3/pkg/containers/discovery.go)

### Key Components

1. **Container Manager**: High-level coordination of container discovery and topology
   - Documentation: [Container Manager](Container-Manager)
   - Implementation: [`internal/containers/manager.go`](https://github.com/antimetal/system-agent/blob/c0854b894e64025481f8ead8ef28d8d60ec148d3/internal/containers/manager.go)
2. **Container Discovery**: Automatic detection of running containers via cgroup paths
   - Implementation: [`pkg/containers/discovery.go`](https://github.com/antimetal/system-agent/blob/c0854b894e64025481f8ead8ef28d8d60ec148d3/pkg/containers/discovery.go)
3. **Cgroup Collectors**: Specialized collectors for CPU and memory metrics
   - CPU: [`pkg/performance/collectors/cgroup_cpu.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_cpu.go)
   - Memory: [`pkg/performance/collectors/cgroup_memory.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cgroup_memory.go)
   - Discovery includes runtime detection from cgroup structure
4. **Metric Enrichment**: Container metadata extraction from cgroup paths
   - Types: [`pkg/performance/types.go#L846-L902`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L846-L902)

## Cgroup v1 vs v2 Differences

### Cgroup v1

- **Structure**: Separate hierarchies for each controller (cpu, memory, etc.)
- **Path Format**: `/sys/fs/cgroup/<controller>/<runtime>/<container_id>/`
- **Files**: Controller-specific files in each hierarchy
- **Example**: `/sys/fs/cgroup/cpu/docker/abc123.../cpu.stat`

### Cgroup v2

- **Structure**: Unified hierarchy with all controllers
- **Path Format**: `/sys/fs/cgroup/<slice>/<scope>/`
- **Files**: Unified interface files (cpu.stat, memory.current, etc.)
- **Example**: `/sys/fs/cgroup/system.slice/docker-abc123.scope/cpu.stat`

### Version Detection

The agent automatically detects the cgroup version:

- **v2 Check**: Presence of `/sys/fs/cgroup/cgroup.controllers`
- **v1 Fallback**: Uses `/proc/cgroups` to enumerate controllers

## Container Runtime Support

### Docker

- **Cgroup Path**: `/sys/fs/cgroup/*/docker/<container_id>`
- **ID Format**: 64-character hexadecimal
- **Systemd Integration**: Optional (docker-<id>.scope)

### Containerd

- **Standalone**: `/sys/fs/cgroup/*/containerd/<container_id>`
- **Kubernetes**: `/sys/fs/cgroup/*/kubepods.slice/.../cri-containerd-<id>.scope`
- **ID Format**: Full or truncated (12-char) hex

### CRI-O

- **Cgroupfs**: `/sys/fs/cgroup/*/crio/<container_id>`
- **Systemd**: `/sys/fs/cgroup/*/machine.slice/crio-<id>.scope`
- **Kubernetes**: Integrated with kubepods hierarchy

### Podman

- **Rootful**: `/sys/fs/cgroup/*/machine.slice/libpod-<id>.scope`
- **Rootless**: `/sys/fs/cgroup/*/user.slice/.../libpod-<id>.scope`
- **ID Format**: 64-character hexadecimal

## Deployment Requirements

### Kubernetes DaemonSet

Required volume mounts and configuration:

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: antimetal-agent
spec:
  template:
    spec:
      containers:
      - name: agent
        volumeMounts:
        - name: cgroup
          mountPath: /host/sys/fs/cgroup
          readOnly: true
        - name: proc
          mountPath: /host/proc
          readOnly: true
        env:
        - name: HOST_CGROUP
          value: "/host/sys/fs/cgroup"
        - name: HOST_PROC
          value: "/host/proc"
      volumes:
      - name: cgroup
        hostPath:
          path: /sys/fs/cgroup
      - name: proc
        hostPath:
          path: /proc
      hostPID: true
      hostNetwork: true
```

### Docker Deployment

For running the agent in Docker:

```bash
docker run -d \
  -v /sys/fs/cgroup:/host/sys/fs/cgroup:ro \
  -v /proc:/host/proc:ro \
  -e HOST_CGROUP=/host/sys/fs/cgroup \
  -e HOST_PROC=/host/proc \
  --pid=host \
  antimetal/system-agent
```

### Security Requirements

- **Read Access**: Agent needs read permissions for cgroup filesystem
- **Capabilities**: No special capabilities required for reading
- **SELinux/AppArmor**: May need policy adjustments for cgroup access

## Use Cases and Examples

### CPU Throttling Detection

Monitor containers experiencing CPU throttling:

```go
// Example metric output from CgroupCPUStats
// Source: https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L846-L868
{
  "ContainerID": "abc123...",
  "ThrottlePercent": 15.5,  // 15.5% of periods throttled
  "ThrottledTime": 1500000000,  // 1.5 seconds throttled
  "Action": "Consider increasing CPU limits"
}
```

**Detection Criteria:**

- Throttle percentage > 5% indicates resource contention
- Sustained throttling suggests under-provisioned CPU limits
- Correlate with application performance metrics

### Memory Pressure Monitoring

Identify containers at risk of OOM kills:

```go
// Example metric output from CgroupMemoryStats
// Source: https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L871-L902
{
  "ContainerID": "def456...",
  "UsagePercent": 92.3,  // Using 92.3% of memory limit
  "FailCount": 45,       // Hit memory limit 45 times
  "SwapUsage": 524288000, // 500MB in swap
  "Risk": "High - potential OOM"
}
```

**Warning Signals:**

- Memory usage > 80% of limit
- Increasing fail count
- Non-zero swap usage
- Previous OOM kills

### Resource Optimization

Identify over-provisioned containers:

```go
// Example analysis
{
  "ContainerID": "ghi789...",
  "CPUUsageAvg": 0.25,     // Using 25% of 1 CPU
  "MemoryUsageAvg": 45.2,  // Using 45.2% of memory
  "Recommendation": "Reduce CPU to 0.5, Memory to 512Mi"
}
```

### Noisy Neighbor Detection

Find containers impacting others on the same node:

```go
// Example detection
{
  "Node": "worker-1",
  "NoisyContainer": "jkl012...",
  "CPUUsage": 3.8,  // Using 3.8 of 4 CPUs
  "Impact": [
    {"Container": "mno345...", "Throttling": true},
    {"Container": "pqr678...", "Throttling": true}
  ]
}
```

## Integration with Kubernetes

### Quality of Service (QoS) Classes

The agent recognizes Kubernetes QoS classes from cgroup paths:

- **Guaranteed**: `kubepods-guaranteed.slice` - Fixed resource allocation
- **Burstable**: `kubepods-burstable.slice` - Can exceed requests up to limits
- **BestEffort**: `kubepods-besteffort.slice` - No resource guarantees

### Pod and Container Mapping

Extract Kubernetes metadata from cgroup paths:

```text
/kubepods-burstable-pod7c5d8e9a_1234_5678_9abc_def012345678.slice/
         ↓                    ↓
    QoS Class             Pod UID

/cri-containerd-abc123def456.scope
                     ↓
              Container ID
```

### Resource Requests vs Limits

Compare actual usage against Kubernetes resource definitions:

| Metric | Request | Limit | Usage | Status |
|--------|---------|-------|-------|--------|
| CPU | 0.5 | 1.0 | 0.9 | Within limits, may throttle |
| Memory | 256Mi | 512Mi | 480Mi | High usage, OOM risk |

## Common Issues and Troubleshooting

### No Containers Detected

**Symptoms:**

- Empty container metrics
- No cgroup directories found

**Solutions:**

1. Verify cgroup mount: `ls -la /sys/fs/cgroup/`
2. Check container runtime: `docker ps` or `crictl ps`
3. Ensure proper volume mounts in deployment
4. Verify agent has read permissions

### Incomplete Metrics

**Symptoms:**

- Missing CPU or memory metrics
- Partial container list

**Solutions:**

1. Check cgroup controller availability: `cat /proc/cgroups`
2. Verify all subsystems mounted: `mount | grep cgroup`
3. Ensure consistent paths across controllers
4. Check for permission issues in logs

### High Resource Usage by Agent

**Symptoms:**

- Agent consuming significant CPU/memory
- Slow metric collection

**Solutions:**

1. Reduce collection frequency if needed
2. Check number of containers being monitored
3. Verify efficient file reading (no repeated opens)
4. Consider filtering specific containers

### Incorrect Container Attribution

**Symptoms:**

- Metrics assigned to wrong container
- Duplicate container entries

**Solutions:**

1. Verify container ID extraction regex
2. Check for runtime version changes
3. Ensure proper runtime detection
4. Look for custom cgroup configurations

## Best Practices

### Performance Optimization

1. **Batch Collection**: Read multiple metrics in single filesystem traversal
2. **Cache File Handles**: Reuse file descriptors where possible
3. **Selective Monitoring**: Filter containers by labels or namespaces
4. **Appropriate Intervals**: Balance accuracy vs overhead (15-30s typical)

### Resource Planning

1. **Set Appropriate Limits**: Avoid both under and over-provisioning
2. **Monitor Trends**: Track usage patterns over time
3. **Alert Early**: Set thresholds below hard limits
4. **Consider Workload Type**: Different patterns for batch vs services

### Security Considerations

1. **Minimal Permissions**: Read-only access to cgroups
2. **No Runtime API**: Reduces attack surface
3. **Audit Access**: Log cgroup filesystem access
4. **Update Regularly**: Keep agent version current

## Configuration Reference

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST_CGROUP` | `/sys/fs/cgroup` | Path to host cgroup mount |
| `HOST_PROC` | `/proc` | Path to host proc mount |
| `COLLECT_INTERVAL` | `15s` | Metric collection frequency |
| `CONTAINER_FILTER` | `""` | Regex to filter containers |

### Collection Configuration

```yaml
collectionConfig:
  hostCgroupPath: "/host/sys/fs/cgroup"
  hostProcPath: "/host/proc"
  collectors:
    - type: cgroup_cpu
      enabled: true
      interval: 15s
    - type: cgroup_memory
      enabled: true
      interval: 15s
```

## Metrics Reference

### CPU Metrics

**Data Structure:** [`CgroupCPUStats`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L846-L868)

- **Usage**: Total CPU time consumed (nanoseconds)
- **Throttling**: Time throttled due to limits (nanoseconds)
- **Shares**: Relative CPU weight
- **Quota**: Hard CPU limit per period

### Memory Metrics

**Data Structure:** [`CgroupMemoryStats`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L871-L902)

- **RSS**: Resident set size (active memory)
- **Cache**: Page cache memory
- **Usage**: Total current usage
- **Limit**: Memory limit in bytes
- **Failures**: Number of allocation failures

## Related Documentation

- [Container Manager](Container-Manager) - Container discovery and topology coordination
- [Cgroup Overview](Cgroup/Overview) - Introduction to cgroup collectors
- [CPU Collector](Cgroup/CPU-Collector) - Detailed CPU metrics documentation
- [Memory Collector](Cgroup/Memory-Collector) - Detailed memory metrics documentation
- [Container Discovery v1](Cgroup/Container-Discovery) - Cgroup v1 discovery patterns
- [Container Discovery v2](Cgroup/Container-Discovery-v2) - Cgroup v2 discovery patterns
- [Testing Guide](Cgroup/Testing) - How to test cgroup collectors

## Next Steps

1. Review the [CPU Collector](Cgroup/CPU-Collector) documentation for detailed CPU metrics
2. Explore the [Memory Collector](Cgroup/Memory-Collector) for memory monitoring
3. Check [Testing Guide](Cgroup/Testing) for validation procedures
4. Configure alerts based on resource thresholds
5. Integrate with your monitoring dashboards
