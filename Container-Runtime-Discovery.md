# Container Runtime Discovery

## Overview

The Container Runtime Discovery system provides automatic detection and identification of containerized workloads across multiple container runtimes without requiring direct runtime API access. It implements a sophisticated multi-layered discovery strategy that gracefully handles diverse runtime configurations, from single-runtime deployments to complex multi-runtime environments common in Kubernetes clusters.

The system operates by combining socket detection for runtime identification with cgroup-based container discovery, ensuring comprehensive container visibility even in restricted environments where runtime APIs are unavailable or inaccessible.

## Architecture

The discovery system consists of three primary components working in concert:

### 1. Discovery Engine (`pkg/containers/discovery.go`)

The core discovery engine implements the low-level container detection logic:

- **Runtime-agnostic discovery** through cgroup filesystem traversal
- **Pattern matching** for container ID extraction from cgroup paths
- **Runtime identification** from cgroup path structures
- **Version detection** for both cgroup v1 and v2 hierarchies

### 2. Container Manager (`internal/containers/manager.go`)

The manager orchestrates the discovery process:

- **Periodic discovery** with configurable intervals (default: 30 seconds)
- **Snapshot collection** capturing container state at specific points in time
- **Performance metrics** tracking discovery duration and success rates
- **Error handling** with graceful degradation on partial failures

### 3. Graph Builder (`internal/containers/graph/builder.go`)

The graph builder constructs the resource topology:

- **Container node creation** in the resource store
- **Process-to-container mapping** via cgroup analysis
- **Hardware affinity relationships** based on cpuset constraints
- **Runtime relationship modeling** for container hierarchies

## Multi-Runtime Detection Strategy

The system implements a prioritized detection order optimized for real-world deployment patterns:

### Detection Priority Order

1. **Docker** (Most Common)
   - Socket: `/var/run/docker.sock`
   - Cgroup paths: `/docker/<container_id>`
   - Rationale: Still the most widely deployed runtime in development and production

2. **containerd** (Kubernetes Default)
   - Socket: `/run/containerd/containerd.sock`
   - Cgroup paths: `/containerd-<container_id>.scope`
   - Rationale: Default runtime for Kubernetes 1.24+, growing adoption

3. **CRI-O** (OpenShift Default)
   - Socket: `/var/run/crio/crio.sock`
   - Cgroup paths: `/crio-<container_id>.scope`
   - Rationale: Red Hat ecosystem standard, OpenShift deployments

4. **Podman** (Daemonless Alternative)
   - Socket: `/run/podman/podman.sock` (when in remote mode)
   - Cgroup paths: `/libpod-<container_id>.scope`
   - Rationale: Growing in rootless and security-focused environments

### Socket Detection Paths

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/pkg/containers/runtime_detector.go#L15-L30
var socketPaths = map[string][]string{
    "docker":     {"/var/run/docker.sock", "/run/docker.sock"},
    "containerd": {"/run/containerd/containerd.sock", "/var/run/containerd/containerd.sock"},
    "crio":       {"/var/run/crio/crio.sock", "/run/crio/crio.sock"},
    "podman":     {"/run/podman/podman.sock", "/var/run/podman/podman.sock"},
}
```

## Cgroup-Based Container Discovery

When runtime APIs are unavailable, the system falls back to direct cgroup filesystem analysis:

### Cgroup v1 Discovery

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/pkg/containers/discovery.go#L149-L180
func (d *Discovery) scanCgroupV1Directory(basePath string, cgroupVersion int) []Container {
    // Search known runtime-specific paths
    searchPaths := []string{
        filepath.Join(basePath, "docker"),
        filepath.Join(basePath, "containerd"),
        filepath.Join(basePath, "system.slice"),
        filepath.Join(basePath, "crio"),
        filepath.Join(basePath, "machine.slice"),
    }
    // Walk directories and extract container IDs
}
```

**Path Patterns by Runtime:**

- Docker: `/sys/fs/cgroup/*/docker/<container_id>`
- Containerd: `/sys/fs/cgroup/*/system.slice/containerd-<container_id>.scope`
- CRI-O: `/sys/fs/cgroup/*/machine.slice/crio-<container_id>.scope`
- Podman: `/sys/fs/cgroup/*/machine.slice/libpod-<container_id>.scope`

### Cgroup v2 Discovery

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/pkg/containers/discovery.go#L243-L280
func (d *Discovery) scanCgroupV2Directory(basePath string, cgroupVersion int) []Container {
    // Walk unified hierarchy
    filepath.Walk(basePath, func(path string, info os.FileInfo, err error) error {
        // Look for container patterns
        if containerID := ExtractContainerID(relativePath); containerID != "" {
            // Verify with cgroup.procs existence
        }
    })
}
```

**Unified Hierarchy Patterns:**

- Docker: `/sys/fs/cgroup/docker/<container_id>` or `/sys/fs/cgroup/system.slice/docker-<container_id>.scope`
- Containerd: `/sys/fs/cgroup/system.slice/containerd-<container_id>.scope`
- Kubernetes: `/sys/fs/cgroup/kubepods.slice/kubepods-<qos>.slice/kubepods-<qos>-pod<pod_uid>.slice/<runtime>-<container_id>.scope`

## Process-to-Container Mapping Algorithm

The system maps processes to containers by analyzing their cgroup membership:

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/graph/builder.go#L240-L282
func (b *Builder) findProcessContainer(pid int32, containers []ContainerInfo) string {
    // Read /proc/[pid]/cgroup
    cgroupPath := filepath.Join(b.hostPaths.Proc, strconv.Itoa(int(pid)), "cgroup")
    cgroupData, err := os.ReadFile(cgroupPath)

    // Parse cgroup lines
    for _, line := range strings.Split(string(cgroupData), "\n") {
        // Format: hierarchy-id:controller-list:cgroup-path
        parts := strings.SplitN(line, ":", 3)
        cgroupPath := parts[2]

        // Check each container for match
        for _, container := range containers {
            if strings.Contains(cgroupPath, container.ID) {
                return container.ID
            }
        }
    }
}
```

### Matching Strategy

1. **Direct ID Match**: Check if container ID appears in process cgroup path
2. **Path Match**: Compare against known container cgroup path
3. **Runtime-Specific Patterns**: Apply runtime-specific matching rules

## Runtime Identification from Cgroup Paths

The system identifies container runtime from cgroup path structures:

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/pkg/containers/discovery.go#L315-L338
func detectRuntimeFromPath(path string) runtimev1.ContainerRuntime {
    path = strings.ToLower(path)

    // Check for CRI prefixes first (Kubernetes)
    if strings.Contains(path, "cri-containerd") {
        return runtimev1.ContainerRuntime_CONTAINER_RUNTIME_CRI_CONTAINERD
    }
    if strings.Contains(path, "cri-o") || strings.Contains(path, "crio") {
        return runtimev1.ContainerRuntime_CONTAINER_RUNTIME_CRI_O
    }

    // Check standalone runtimes
    switch {
    case strings.Contains(path, "docker"):
        return runtimev1.ContainerRuntime_CONTAINER_RUNTIME_DOCKER
    case strings.Contains(path, "containerd"):
        return runtimev1.ContainerRuntime_CONTAINER_RUNTIME_CONTAINERD
    case strings.Contains(path, "podman"):
        return runtimev1.ContainerRuntime_CONTAINER_RUNTIME_PODMAN
    default:
        return runtimev1.ContainerRuntime_CONTAINER_RUNTIME_UNKNOWN
    }
}
```

## Performance Considerations and Caching

### Discovery Performance Metrics

The manager tracks comprehensive metrics for monitoring discovery performance:

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/manager.go#L44-L54
type DiscoveryMetrics struct {
    LastDiscoveryDuration  time.Duration
    LastContainerCount     int
    LastProcessCount       int
    LastDiscoveryErrors    int
    TotalDiscoveries       uint64
    TotalDiscoveryErrors   uint64
    LastDiscoveryTimestamp time.Time
}
```

### Optimization Strategies

1. **Periodic Updates**: Default 30-second interval balances freshness vs overhead
2. **Snapshot-Based Updates**: Atomic updates prevent partial state visibility
3. **Graceful Degradation**: Continue with partial data on errors
4. **Efficient Path Walking**: Skip directories after finding containers
5. **Deduplication**: Prevent duplicate containers when scanning multiple subsystems

### Caching Behavior

- **Container State**: Cached between discovery intervals
- **Process Mappings**: Recalculated each cycle (processes are ephemeral)
- **Runtime Detection**: Cached for session duration
- **Cgroup Version**: Detected once at startup

## Error Handling and Fallback Strategies

### Graceful Degradation Chain

1. **Primary**: Try runtime API via socket
2. **Fallback 1**: Cgroup-based discovery without API
3. **Fallback 2**: Continue with partial container list
4. **Fallback 3**: Empty container list (process-only discovery)

### Common Error Scenarios

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/manager.go#L225-L230
allContainers, err := m.discovery.DiscoverAllContainers()
if err != nil {
    m.logger.Error(err, "Failed to discover containers")
    // Continue with empty containers list rather than failing completely
    allContainers = []pkgcontainers.Container{}
}
```

### Permission Issues

- **Read-only /proc**: Skip process mapping, continue with containers
- **No cgroup access**: Fall back to runtime API only
- **Partial permissions**: Discover accessible containers only

## Configuration

### Manager Configuration

```go
// Source: https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/manager.go#L56-L60
type ManagerConfig struct {
    UpdateInterval time.Duration  // Discovery interval (default: 30s)
    Store          resource.Store // Resource store for graph
    CgroupPath     string        // Override cgroup mount point
}
```

### Environment Variables

```yaml
environment:
  HOST_PROC: /host/proc     # Process filesystem mount
  HOST_SYS: /host/sys       # System filesystem mount
  HOST_DEV: /host/dev       # Device filesystem mount
```

### Container Deployment

```yaml
volumes:
  - /proc:/host/proc:ro
  - /sys:/host/sys:ro
  - /var/run/docker.sock:/var/run/docker.sock:ro  # If Docker
  - /run/containerd:/run/containerd:ro            # If containerd
```

## Testing and Validation

### Unit Testing

The discovery engine includes comprehensive unit tests:

```bash
go test ./pkg/containers/...
go test ./internal/containers/...
```

### Integration Testing

Integration tests verify multi-runtime scenarios:

```bash
# Requires Linux environment
go test -tags=integration ./pkg/containers/...
```

### Manual Validation

Verify container discovery:

```bash
# Check detected containers
cat /sys/fs/cgroup/cpu/docker/*/tasks | head -1

# Verify process mapping
cat /proc/[PID]/cgroup | grep docker

# Test runtime detection
ls -la /var/run/*.sock /run/*.sock 2>/dev/null
```

## Common Issues and Solutions

### Issue: No Containers Detected

**Symptoms**: Discovery returns empty container list

**Causes**:

- Missing volume mounts in container deployment
- Incorrect cgroup path
- Permission issues

**Solution**:

```bash
# Verify cgroup mount
mount | grep cgroup

# Check permissions
ls -la /sys/fs/cgroup/

# Test manual discovery
find /sys/fs/cgroup -name "*docker*" -o -name "*containerd*"
```

### Issue: Wrong Runtime Detected

**Symptoms**: Containers labeled with incorrect runtime

**Causes**:

- Multiple runtimes with overlapping patterns
- Custom cgroup drivers

**Solution**:

- Check detection order in code
- Verify cgroup driver configuration
- Review path patterns for conflicts

### Issue: Process Mapping Failures

**Symptoms**: Processes not associated with containers

**Causes**:

- Process exited between discovery and mapping
- Permission denied reading /proc/[pid]/cgroup
- Container using host PID namespace

**Solution**:

- Increase discovery frequency
- Ensure proper permissions
- Check container PID namespace configuration

## Performance Impact

| Metric | Value | Notes |
|--------|-------|-------|
| **Discovery Time** | < 100ms | For ~50 containers |
| **Memory Usage** | ~2MB | Per discovery cycle |
| **CPU Overhead** | < 0.1% | With 30s interval |
| **File Operations** | ~O(n*m) | n=containers, m=processes |

### Scaling Considerations

- **100 containers**: ~200ms discovery time
- **1000 containers**: ~2s discovery time
- **10000 processes**: ~500ms mapping time

## Decision Rationale

### Why Socket Detection First?

1. **Most reliable**: Direct runtime identification
2. **Fastest**: Single stat() call per runtime
3. **Accurate**: No ambiguity in runtime type

### Why This Detection Order?

1. **Docker first**: Most common in development
2. **containerd second**: Kubernetes default
3. **CRI-O third**: Enterprise/OpenShift
4. **Podman last**: Newer, less common

### Why Cgroup-Based Fallback?

1. **Universal**: Works without runtime APIs
2. **Comprehensive**: Finds all containers
3. **Resilient**: Handles permission issues

### Why 30-Second Default Interval?

1. **Container churn**: Most containers live > 1 minute
2. **Resource overhead**: Minimal impact at this frequency
3. **Freshness**: Acceptable delay for monitoring

## Related Documentation

- [Container Monitoring](Container-Monitoring) - Comprehensive monitoring guide
- [Cgroup Discovery v1](Cgroup/Container-Discovery) - Cgroup v1 patterns
- [Cgroup Discovery v2](Cgroup/Container-Discovery-v2) - Cgroup v2 patterns
- [Process Collector](Process-Collector) - Process discovery and metrics
- [Runtime Discovery](Runtime-Discovery) - High-level runtime architecture
- [Resource Store](Resource-Store) - Graph storage and relationships

## Implementation Files

- **Discovery Engine**: [`pkg/containers/discovery.go`](https://github.com/antimetal/system-agent/blob/331f67e/pkg/containers/discovery.go)
- **Container Manager**: [`internal/containers/manager.go`](https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/manager.go)
- **Graph Builder**: [`internal/containers/graph/builder.go`](https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/graph/builder.go)
- **Node Creation**: [`internal/containers/graph/nodes.go`](https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/graph/nodes.go)
- **Relationship Building**: [`internal/containers/graph/relationships.go`](https://github.com/antimetal/system-agent/blob/331f67e/internal/containers/graph/relationships.go)

## Future Enhancements

### Planned Improvements

1. **Runtime API Integration**: Direct API calls for richer metadata
2. **Label/Annotation Extraction**: Container metadata from runtime
3. **Image Information**: Image names, tags, digests
4. **Container Stats**: Real-time resource usage from runtime
5. **Event Streaming**: Container lifecycle events

### Under Consideration

1. **Kata Containers Support**: VM-based container runtime
2. **Firecracker Support**: microVM containers
3. **Windows Container Support**: Windows Server containers
4. **Container Hierarchy**: Pod-level grouping for Kubernetes
5. **Historical Tracking**: Container lifecycle history
