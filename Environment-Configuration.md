# Environment Configuration

## Overview

The environment configuration package (`pkg/config/environment`) provides a centralized interface for accessing environment variables and system configuration needed by the Antimetal System Agent. This package ensures consistent access to host paths and node identification across all agent components, particularly important when running in containerized environments where the host filesystem is mounted at non-standard locations.

The package abstracts environment variable access and provides fallback mechanisms to ensure the agent can operate correctly in various deployment scenarios, from bare metal installations to Kubernetes pods with custom volume mounts.

## Technical Details

| Property | Value |
|----------|-------|
| **Package** | `pkg/config/environment` |
| **Import Path** | `github.com/antimetal/system-agent/pkg/config/environment` |
| **Platform** | Linux primarily, with OS-agnostic fallbacks |
| **Availability** | System Agent v1.0.0+ |

## Core Functions

### GetNodeName()

Returns the name of the node where the agent is running.

```go
func GetNodeName() string
```

**Behavior**:

- Returns the value of `NODE_NAME` environment variable if set
- Falls back to system hostname via `os.Hostname()` if `NODE_NAME` is not set
- Returns "unknown" if hostname retrieval fails

**Usage Context**:

- Kubernetes deployments typically set `NODE_NAME` via Downward API
- Bare metal installations rely on hostname fallback
- Critical for metrics attribution and resource identification

### GetClusterName()

Returns the name of the cluster where the agent is deployed.

```go
func GetClusterName() string
```

**Behavior**:

- Returns the value of `CLUSTER_NAME` environment variable
- Returns empty string if not set
- No fallback mechanism as cluster name must be explicitly configured

**Usage Context**:

- Set during deployment to identify the Kubernetes cluster
- Used for multi-cluster monitoring scenarios
- Required for proper data segregation in the Antimetal platform

### GetHostPaths()

Returns a struct containing paths to critical system directories.

```go
func GetHostPaths() HostPaths

type HostPaths struct {
    Proc string // Path to /proc filesystem
    Sys  string // Path to /sys filesystem
    Dev  string // Path to /dev filesystem
}
```

**Default Values**:

- `Proc`: `/proc` (or `HOST_PROC` if set)
- `Sys`: `/sys` (or `HOST_SYS` if set)
- `Dev`: `/dev` (or `HOST_DEV` if set)

**Usage Context**:

- Essential for containerized deployments where host filesystems are mounted at `/host/*`
- Performance collectors use these paths to read system metrics
- Hardware manager uses these paths for device enumeration

## Environment Variables

### NODE_NAME

- **Purpose**: Identifies the specific node in a cluster
- **Default**: Falls back to system hostname
- **Set By**: Kubernetes Downward API or deployment configuration
- **Example**: `NODE_NAME=worker-node-01`

### CLUSTER_NAME

- **Purpose**: Identifies the Kubernetes cluster
- **Default**: Empty string (no fallback)
- **Set By**: Deployment configuration
- **Example**: `CLUSTER_NAME=production-us-east-1`

### POD_NAME

- **Purpose**: Pod name from Kubernetes downward API
- **Default**: Empty string (no fallback - gracefully degrades when not running in Kubernetes)
- **Set By**: Kubernetes Downward API: `fieldRef.fieldPath: metadata.name`
- **Usage**: Used to create Pod → Instance relationships in CloudInventory for agent identification
- **Example**: `POD_NAME=antimetal-agent-zk7l7`
- **Required For**: Instance resource publishing in Kubernetes environments
- **Availability**: System Agent v2.0.0+

### POD_NAMESPACE

- **Purpose**: Pod namespace from Kubernetes downward API
- **Default**: Empty string (no fallback - gracefully degrades when not running in Kubernetes)
- **Set By**: Kubernetes Downward API: `fieldRef.fieldPath: metadata.namespace`
- **Usage**: Used to properly scope Pod → Instance relationships in multi-namespace deployments
- **Example**: `POD_NAMESPACE=antimetal-system`
- **Required For**: Proper namespace scoping of Instance resources
- **Availability**: System Agent v2.0.0+

### POD_UID

- **Purpose**: Pod UID from Kubernetes downward API
- **Default**: Empty string (no fallback - gracefully degrades when not running in Kubernetes)
- **Set By**: Kubernetes Downward API: `fieldRef.fieldPath: metadata.uid`
- **Usage**: Unique identifier for the pod, used for unambiguous Pod → Instance relationships
- **Example**: `POD_UID=1a2b3c4d-5e6f-7g8h-9i0j-1k2l3m4n5o6p`
- **Required For**: Unique pod identification in Instance relationships
- **Availability**: System Agent v2.0.0+

### HOST_PROC

- **Purpose**: Path to the `/proc` filesystem
- **Default**: `/proc`
- **Container Value**: `/host/proc` (typical)
- **Usage**: Reading process information, CPU stats, memory stats

### HOST_SYS

- **Purpose**: Path to the `/sys` filesystem
- **Default**: `/sys`
- **Container Value**: `/host/sys` (typical)
- **Usage**: Reading device information, network stats, block device stats

### HOST_DEV

- **Purpose**: Path to the `/dev` filesystem
- **Default**: `/dev`
- **Container Value**: `/host/dev` (typical)
- **Usage**: Accessing device files, hardware enumeration

## Containerized Deployment

When running the System Agent in a container, the host filesystem must be mounted to allow access to system metrics. The environment configuration package handles the path translation transparently.

### Kubernetes Deployment Example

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
        image: antimetal/system-agent:latest
        env:
        - name: NODE_NAME
          valueFrom:
            fieldRef:
              fieldPath: spec.nodeName
        - name: POD_NAME
          valueFrom:
            fieldRef:
              fieldPath: metadata.name
        - name: POD_NAMESPACE
          valueFrom:
            fieldRef:
              fieldPath: metadata.namespace
        - name: POD_UID
          valueFrom:
            fieldRef:
              fieldPath: metadata.uid
        - name: CLUSTER_NAME
          value: "production-cluster"
        - name: HOST_PROC
          value: "/host/proc"
        - name: HOST_SYS
          value: "/host/sys"
        - name: HOST_DEV
          value: "/host/dev"
        volumeMounts:
        - name: proc
          mountPath: /host/proc
          readOnly: true
        - name: sys
          mountPath: /host/sys
          readOnly: true
        - name: dev
          mountPath: /host/dev
          readOnly: true
      volumes:
      - name: proc
        hostPath:
          path: /proc
      - name: sys
        hostPath:
          path: /sys
      - name: dev
        hostPath:
          path: /dev
```

### Docker Compose Example

```yaml
version: '3.8'
services:
  antimetal-agent:
    image: antimetal/system-agent:latest
    environment:
      NODE_NAME: ${HOSTNAME}
      CLUSTER_NAME: local-development
      HOST_PROC: /host/proc
      HOST_SYS: /host/sys
      HOST_DEV: /host/dev
    volumes:
      - /proc:/host/proc:ro
      - /sys:/host/sys:ro
      - /dev:/host/dev:ro
```

## Integration with Performance Collectors

Performance collectors automatically use the configured host paths to read system metrics. This integration is transparent to the collector implementations.

### Example: CPU Collector Integration

```go
import (
    "github.com/antimetal/system-agent/pkg/config/environment"
    "github.com/antimetal/system-agent/pkg/performance/collectors"
)

func initializeCPUCollector() (*collectors.CPUCollector, error) {
    paths := environment.GetHostPaths()

    // Collector automatically uses paths.Proc for /proc/stat access
    return collectors.NewCPUCollector(
        collectors.WithProcPath(paths.Proc),
    )
}
```

### Example: Memory Collector Integration

```go
func readMemoryInfo() (*MemInfo, error) {
    paths := environment.GetHostPaths()
    memInfoPath := filepath.Join(paths.Proc, "meminfo")

    data, err := os.ReadFile(memInfoPath)
    if err != nil {
        return nil, fmt.Errorf("failed to read %s: %w", memInfoPath, err)
    }

    // Parse memory information
    return parseMemInfo(data)
}
```

## Integration with Hardware Manager

The hardware manager uses environment configuration to enumerate devices and gather hardware information.

```go
import (
    "github.com/antimetal/system-agent/pkg/config/environment"
    "github.com/antimetal/system-agent/pkg/hardware"
)

func initializeHardwareManager() (*hardware.Manager, error) {
    paths := environment.GetHostPaths()
    nodeName := environment.GetNodeName()

    return hardware.NewManager(
        hardware.WithPaths(paths),
        hardware.WithNodeName(nodeName),
    )
}
```

## Usage Examples

### Basic Usage

```go
package main

import (
    "fmt"
    "github.com/antimetal/system-agent/pkg/config/environment"
)

func main() {
    // Get node identification
    nodeName := environment.GetNodeName()
    clusterName := environment.GetClusterName()

    fmt.Printf("Running on node: %s\n", nodeName)
    if clusterName != "" {
        fmt.Printf("Part of cluster: %s\n", clusterName)
    }

    // Get filesystem paths
    paths := environment.GetHostPaths()
    fmt.Printf("Reading metrics from:\n")
    fmt.Printf("  /proc at: %s\n", paths.Proc)
    fmt.Printf("  /sys at: %s\n", paths.Sys)
    fmt.Printf("  /dev at: %s\n", paths.Dev)
}
```

### Collector Initialization

```go
func initializeCollectors() ([]performance.Collector, error) {
    paths := environment.GetHostPaths()

    collectors := []performance.Collector{}

    // CPU collector
    cpu, err := collectors.NewCPUCollector(
        collectors.WithProcPath(paths.Proc),
    )
    if err == nil {
        collectors = append(collectors, cpu)
    }

    // Memory collector
    mem, err := collectors.NewMemoryCollector(
        collectors.WithProcPath(paths.Proc),
    )
    if err == nil {
        collectors = append(collectors, mem)
    }

    // Network collector
    net, err := collectors.NewNetworkCollector(
        collectors.WithProcPath(paths.Proc),
        collectors.WithSysPath(paths.Sys),
    )
    if err == nil {
        collectors = append(collectors, net)
    }

    return collectors, nil
}
```

### Path Validation

```go
func validateEnvironment() error {
    paths := environment.GetHostPaths()

    // Check /proc availability
    if _, err := os.Stat(paths.Proc); err != nil {
        return fmt.Errorf("/proc not accessible at %s: %w", paths.Proc, err)
    }

    // Check critical /proc files
    criticalFiles := []string{
        filepath.Join(paths.Proc, "stat"),
        filepath.Join(paths.Proc, "meminfo"),
        filepath.Join(paths.Proc, "loadavg"),
    }

    for _, file := range criticalFiles {
        if _, err := os.Stat(file); err != nil {
            return fmt.Errorf("critical file %s not found: %w", file, err)
        }
    }

    return nil
}
```

## Configuration Best Practices

### Deployment Configuration

1. **Always set NODE_NAME** in Kubernetes deployments using Downward API
2. **Set CLUSTER_NAME** to uniquely identify your cluster
3. **Configure host paths** consistently across all containers in a pod
4. **Use read-only mounts** for security when mounting host filesystems

### Development Environment

For local development, you can override paths for testing:

```bash
# Test with custom paths
export HOST_PROC=/tmp/test-proc
export HOST_SYS=/tmp/test-sys
export NODE_NAME=test-node
export CLUSTER_NAME=development

# Run agent with test configuration
./system-agent
```

### Container Security

When mounting host filesystems:

```yaml
securityContext:
  readOnlyRootFilesystem: true
  runAsNonRoot: true
  runAsUser: 65532
  capabilities:
    drop:
    - ALL
    add:
    - SYS_PTRACE  # If needed for process inspection
```

## Common Issues

### Missing Environment Variables

**Symptoms**: Node name shows as hostname instead of Kubernetes node name

**Cause**: NODE_NAME environment variable not set

**Solution**:

```yaml
env:
- name: NODE_NAME
  valueFrom:
    fieldRef:
      fieldPath: spec.nodeName
```

### Incorrect Host Paths

**Symptoms**: Collectors fail with "file not found" errors

**Cause**: Host filesystem not mounted or wrong path configured

**Solution**:

```bash
# Verify mounts
mount | grep -E "/host/(proc|sys|dev)"

# Check environment
env | grep HOST_

# Verify file access
ls -la $HOST_PROC/stat
```

### Container Permission Errors

**Symptoms**: "Permission denied" when reading /proc or /sys files

**Cause**: Insufficient container privileges

**Solution**:

```yaml
securityContext:
  privileged: true  # Only if absolutely necessary
  # Or add specific capabilities
  capabilities:
    add:
    - SYS_PTRACE
    - DAC_READ_SEARCH
```

## Testing Considerations

### Unit Testing

```go
func TestWithMockEnvironment(t *testing.T) {
    // Save original values
    originalProc := os.Getenv("HOST_PROC")
    originalNode := os.Getenv("NODE_NAME")

    // Set test values
    os.Setenv("HOST_PROC", "/tmp/test-proc")
    os.Setenv("NODE_NAME", "test-node")

    // Run tests
    paths := environment.GetHostPaths()
    assert.Equal(t, "/tmp/test-proc", paths.Proc)

    nodeName := environment.GetNodeName()
    assert.Equal(t, "test-node", nodeName)

    // Restore
    os.Setenv("HOST_PROC", originalProc)
    os.Setenv("NODE_NAME", originalNode)
}
```

### Integration Testing

```go
func TestRealFilesystemAccess(t *testing.T) {
    if testing.Short() {
        t.Skip("Skipping integration test")
    }

    paths := environment.GetHostPaths()

    // Verify actual filesystem access
    info, err := os.Stat(paths.Proc)
    require.NoError(t, err)
    assert.True(t, info.IsDir())

    // Check for expected proc files
    statPath := filepath.Join(paths.Proc, "stat")
    _, err = os.Stat(statPath)
    assert.NoError(t, err)
}
```

## Performance Considerations

- **Function calls are lightweight**: No caching needed as environment variables are already cached by the OS
- **Path resolution is fast**: Simple string concatenation, no filesystem operations
- **Thread-safe**: Environment variables are read-only after process start

## Migration Notes

### From Hardcoded Paths

If migrating from hardcoded paths:

```go
// Old approach
const procPath = "/proc"
file := procPath + "/stat"

// New approach
import "github.com/antimetal/system-agent/pkg/config/environment"

paths := environment.GetHostPaths()
file := filepath.Join(paths.Proc, "stat")
```

### From Direct Environment Access

If migrating from direct `os.Getenv()` calls:

```go
// Old approach
nodeName := os.Getenv("NODE_NAME")
if nodeName == "" {
    nodeName, _ = os.Hostname()
}

// New approach
nodeName := environment.GetNodeName()
```

## Related Documentation

- [Performance Collectors](Performance-Collectors) - Primary consumers of environment configuration
- [Container Monitoring](Container-Monitoring) - Uses host paths for cgroup access
- [Hardware Discovery](Hardware-Discovery) - Uses device paths for enumeration
- [Kubernetes Deployment](Kubernetes-Deployment) - Complete deployment configuration examples
