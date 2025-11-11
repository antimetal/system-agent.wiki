# Cgroup Collectors Overview

The Antimetal Agent provides comprehensive container-level resource monitoring through cgroup collectors on **Linux systems**. These collectors automatically discover and monitor containers running in Kubernetes pods without requiring runtime API access, providing deep insights into container resource usage, limits, and performance characteristics.

## Executive Summary

The cgroup collectors form the backbone of container monitoring in the System Agent, enabling visibility into resource consumption at the container level rather than just the pod level. This granular monitoring is essential for identifying performance bottlenecks, detecting resource contention, and optimizing container deployments. By reading directly from the Linux cgroup filesystem, these collectors work across all major container runtimes without requiring API integrations.

## Quick Navigation

### Core Documentation
- **[CPU Collector](CPU-Collector)** - Container CPU usage, throttling, and scheduling metrics
- **[Memory Collector](Memory-Collector)** - Container memory consumption, limits, and pressure
- **[Container Discovery](Container-Discovery)** - How containers are discovered and mapped
- **[Container Discovery v2](Container-Discovery-v2)** - Enhanced cgroup v2 discovery patterns

### Integration Guides
- **[Container Monitoring Guide](../Container-Monitoring)** - Comprehensive deployment and usage guide
- **[Container Manager](../Container-Manager)** - High-level coordination component
- **[Container Runtime Discovery](../Container-Runtime-Discovery)** - Multi-runtime detection

### Support Documentation
- **[Compatibility Guide](Compatibility)** - Version and runtime support matrix
- **[Testing Guide](Testing)** - Testing and validation procedures

## Architecture Overview

The cgroup collectors operate within a layered architecture that separates container discovery from metrics collection:

```mermaid
graph TD
    subgraph "Container Manager Layer"
        CM[Container Manager<br/>internal/containers/manager.go]
        CD[Container Discovery<br/>pkg/containers/discovery.go]
        CM --> CD
    end

    subgraph "Cgroup Filesystem"
        CGV1[/sys/fs/cgroup/v1]
        CGV2[/sys/fs/cgroup/v2]
    end

    subgraph "Collectors"
        CPU[CgroupCPUCollector]
        MEM[CgroupMemoryCollector]
    end

    subgraph "Event Router"
        ER[Event Router<br/>MetricEvents]
    end

    CD --> CGV1
    CD --> CGV2
    CPU --> CGV1
    CPU --> CGV2
    MEM --> CGV1
    MEM --> CGV2

    CM --> CPU
    CM --> MEM
    CPU --> ER
    MEM --> ER

    ER --> OTEL[OpenTelemetry Export]
    ER --> INT[Intake Service]
```

### Data Flow

1. **Discovery Phase**: Container Manager uses the discovery component to scan cgroup paths
2. **Container Detection**: Identifies containers by parsing cgroup paths for container IDs
3. **Metrics Collection**: Collectors read metrics from discovered container cgroup paths
4. **Event Emission**: Metrics are emitted as `MetricEvent` structures to the Event Router
5. **Export**: Consumers process events for OpenTelemetry export or Antimetal intake

## Feature Matrix

### Runtime Support

| Runtime | Version Support | Cgroup v1 | Cgroup v2 | Auto-Discovery | Notes |
|---------|----------------|-----------|-----------|----------------|-------|
| **Docker** | 19.03+ | ✅ | ✅ | ✅ | Full support |
| **containerd** | 1.4.0+ | ✅ | ✅ | ✅ | Kubernetes default |
| **CRI-O** | 1.17.0+ | ✅ | ✅ | ✅ | OpenShift default |
| **Podman** | 3.0+ | ✅ | ✅ | ✅ | Rootless supported |

### Metrics Coverage

| Collector | Metrics Count | Cgroup v1 | Cgroup v2 | Delta Support | Continuous Mode |
|-----------|--------------|-----------|-----------|---------------|-----------------|
| **CPU** | 15+ | ✅ | ✅ | ✅ | ✅ |
| **Memory** | 20+ | ✅ | ✅ | ✅ | ✅ |

### Platform Requirements

| Requirement | Minimum | Recommended | Notes |
|------------|---------|-------------|-------|
| **Linux Kernel** | 3.10 | 5.4+ | Cgroup v2 requires 4.5+ |
| **Cgroup Version** | v1 | v2 | Auto-detected |
| **Permissions** | Read `/sys/fs/cgroup` | Read-only mount | No root required |

## Container Discovery Details

### Discovery Mechanism

The container discovery system automatically identifies containers by analyzing cgroup paths:

#### Cgroup v1 Discovery

In cgroup v1, container cgroups follow predictable patterns:

```
/sys/fs/cgroup/cpu/kubepods/burstable/<pod_uid>/<container_id>
/sys/fs/cgroup/memory/docker/<container_id>
/sys/fs/cgroup/cpu/system.slice/docker-<container_id>.scope
```

Key patterns:
- **Kubernetes**: Paths contain `kubepods` with QoS class subdirectories
- **Docker**: Direct container ID or `docker-<id>.scope` format
- **Systemd**: Uses `.scope` units for container cgroups

#### Cgroup v2 Discovery

Cgroup v2 uses a unified hierarchy:

```
/sys/fs/cgroup/system.slice/docker-<container_id>.scope
/sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod<uid>.slice/cri-containerd-<container_id>.scope
```

Key patterns:
- **Unified Hierarchy**: All controllers in single tree
- **Systemd Integration**: `.slice` and `.scope` units
- **Runtime Prefixes**: `docker-`, `cri-containerd-`, `crio-`

### Container ID Extraction

The discovery system extracts container IDs using regex patterns:

| Runtime | Pattern | Example |
|---------|---------|---------|
| **Docker** | `docker-([0-9a-f]{64})\.scope` | `docker-abc123...def456.scope` |
| **containerd** | `cri-containerd-([0-9a-f]{64})\.scope` | `cri-containerd-abc123...def456.scope` |
| **CRI-O** | `crio-([0-9a-f]{64})\.scope` | `crio-abc123...def456.scope` |
| **Generic** | Last 64-char hex in path | Fallback pattern |

## Configuration

### Collector Configuration

<details>
<summary>YAML Configuration Example</summary>

```yaml
performance:
  collectors:
    cgroup_cpu:
      enabled: true
      interval: 10s
      discover_interval: 30s  # Container discovery frequency

    cgroup_memory:
      enabled: true
      interval: 10s
      include_cache: true      # Include page cache metrics
      include_swap: true       # Include swap metrics
```

</details>

### Kubernetes Deployment

Required volume mounts for container monitoring:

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
        - name: sys
          mountPath: /host/sys
          readOnly: true
        - name: proc
          mountPath: /host/proc
          readOnly: true
        env:
        - name: HOST_SYS
          value: /host/sys
        - name: HOST_PROC
          value: /host/proc
      volumes:
      - name: sys
        hostPath:
          path: /sys
          type: Directory
      - name: proc
        hostPath:
          path: /proc
          type: Directory
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST_SYS` | `/sys` | Path to host's `/sys` filesystem |
| `HOST_PROC` | `/proc` | Path to host's `/proc` filesystem |
| `CGROUP_ROOT` | Auto-detect | Override cgroup root path |

## Common Use Cases

### Kubernetes Pod Monitoring

Monitor resource usage across all containers in a pod:

```go
// Collectors automatically discover all containers
// and emit metrics tagged with:
// - container_id: Full container ID
// - container_name: From K8s metadata
// - pod_name: Parent pod name
// - namespace: K8s namespace
```

Metrics enable:
- Per-container resource accounting
- QoS class enforcement verification
- Init container resource tracking
- Sidecar resource isolation

### Standalone Container Monitoring

Monitor Docker or Podman containers outside Kubernetes:

```bash
# Docker deployment
docker run -v /sys:/host/sys:ro \
           -e HOST_SYS=/host/sys \
           antimetal/agent
```

Use cases:
- Development environment monitoring
- Edge deployments
- Non-Kubernetes container platforms

### Multi-Runtime Environments

The collectors handle mixed runtime environments automatically:

```text
Node with multiple runtimes:
├── Docker containers (application workloads)
├── containerd containers (Kubernetes system)
└── Podman containers (user workloads)

All discovered and monitored uniformly
```

## Troubleshooting Quick Reference

### Common Issues

<details>
<summary>Permission Denied Errors</summary>

**Symptoms**: `open /sys/fs/cgroup: permission denied`

**Solution**:
```yaml
# Ensure readOnly mount
volumeMounts:
- name: sys
  mountPath: /host/sys
  readOnly: true  # Important!
```

</details>

<details>
<summary>Missing Container Metrics</summary>

**Symptoms**: Some containers not appearing in metrics

**Diagnosis**:
```bash
# Check cgroup paths
ls -la /sys/fs/cgroup/*/kubepods/

# Verify container is using expected runtime
crictl ps  # or docker ps
```

</details>

<details>
<summary>Incorrect Cgroup Version Detection</summary>

**Symptoms**: Wrong metrics or missing features

**Debug Commands**:
```bash
# Check cgroup version
mount | grep cgroup

# For cgroup v2
[ -f /sys/fs/cgroup/cgroup.controllers ] && echo "cgroup v2"

# For cgroup v1
[ -d /sys/fs/cgroup/cpu ] && echo "cgroup v1"
```

</details>

### Debug Commands

```bash
# List all container cgroups
find /sys/fs/cgroup -name "*.scope" -o -name "docker-*" 2>/dev/null

# Check specific container
CONTAINER_ID="abc123..."
find /sys/fs/cgroup -name "*${CONTAINER_ID}*" 2>/dev/null

# Verify collector is working
kubectl logs -n antimetal-system <agent-pod> | grep -i cgroup
```

### Log Inspection

Key log messages to look for:

```text
# Successful discovery
INFO    Found container cgroup  {"path": "/sys/fs/cgroup/...", "id": "abc123..."}

# Version detection
INFO    Detected cgroup version {"version": "v2"}

# Collection errors
ERROR   Failed to read cpu stats {"error": "no such file", "path": "..."}
```

## Performance Impact

### Collection Overhead

| Metric | Typical Value | Notes |
|--------|--------------|-------|
| **CPU per collection** | < 0.1% | Reading filesystem is efficient |
| **Memory overhead** | ~2MB | Minimal state maintenance |
| **Filesystem reads** | ~20-50/interval | Depends on container count |
| **Collection latency** | < 10ms | Per container |

### Optimization Guidelines

<details>
<summary>Performance Tuning</summary>

1. **Adjust Collection Interval**:
   ```yaml
   interval: 30s  # Increase for lower overhead
   ```

2. **Disable Unused Metrics**:
   ```yaml
   cgroup_memory:
     include_cache: false  # Skip if not needed
   ```

3. **Container Discovery Caching**:
   ```yaml
   discover_interval: 60s  # Reduce discovery frequency
   ```

</details>

### Scalability

| Container Count | CPU Impact | Memory Impact | Recommended Interval |
|----------------|------------|---------------|---------------------|
| 1-10 | < 0.1% | < 1MB | 10s |
| 10-50 | < 0.5% | < 5MB | 15s |
| 50-100 | < 1% | < 10MB | 30s |
| 100+ | ~1-2% | ~20MB | 60s |

## Related Documentation

### Core Components
- **[Container Manager](../Container-Manager)** - High-level container coordination and lifecycle management
- **[Container Graph Architecture](../Container-Graph-Architecture)** - Process and container relationship mapping
- **[Runtime Discovery](../Runtime-Discovery)** - Advanced topology and relationship discovery

### Collector Details
- **[CPU Collector](CPU-Collector)** - Deep dive into CPU metrics and throttling detection
- **[Memory Collector](Memory-Collector)** - Memory metrics, limits, and pressure monitoring

### Integration Guides
- **[Container Monitoring Guide](../Container-Monitoring)** - Complete deployment and operational guide
- **[OpenTelemetry Integration](../OpenTelemetry-Integration)** - How metrics are exported
- **[Performance Collectors](../Performance-Collectors)** - Overview of all system collectors

### Platform Specifics
- **[Kubernetes Integration](../Kubernetes-Integration)** - Kubernetes-specific features and configuration
- **[Deployment Modes](../Deployment-Modes)** - Kubernetes vs standalone deployment options

### Support Resources
- **[Compatibility Guide](Compatibility)** - Detailed version and runtime compatibility matrix
- **[Testing Guide](Testing)** - How to test and validate cgroup collectors
- **[Troubleshooting Guide](../Troubleshooting)** - System-wide troubleshooting resources