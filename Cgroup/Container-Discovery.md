# Container Discovery via Cgroup v1

## Overview

Container discovery in cgroup v1 is complex due to the hierarchical nature of cgroup subsystems and the variety of ways different container runtimes organize their cgroups. This document explains the patterns used by the Antimetal Agent to discover containers across different runtimes.

## Background: Cgroup v1 Architecture

Cgroup v1 uses separate hierarchies for each resource controller (cpu, memory, blkio, etc.). Each container typically appears in multiple subsystem hierarchies with the same path structure.

**Key References:**

- [Linux Kernel Cgroup v1 Documentation](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v1/index.html)
- [Red Hat Resource Management Guide](https://access.redhat.com/documentation/en-us/red_hat_enterprise_linux/7/html/resource_management_guide/chap-introduction_to_control_groups)

## Container Runtime Patterns

### Docker

Docker organizes containers under a dedicated `docker` directory in each cgroup subsystem.

**Path Pattern:**

```text
/sys/fs/cgroup/<subsystem>/docker/<container_id>/
```text

**Example:**

```text
/sys/fs/cgroup/memory/docker/e4b6c2d8a9f3.../
/sys/fs/cgroup/cpu/docker/e4b6c2d8a9f3.../
```text

**Characteristics:**

- Uses full 64-character hexadecimal container IDs
- Consistent path across all subsystems
- No systemd integration in older versions

**References:**

- [Docker Runtime Specification](https://github.com/moby/moby/blob/master/docs/runtime.md)
- [Docker Cgroup Driver Documentation](https://docs.docker.com/config/containers/runmetrics/)

### Containerd

Containerd can operate in multiple modes, with different path patterns for each.

#### Standalone Containerd

**Path Pattern:**

```text
/sys/fs/cgroup/<subsystem>/system.slice/containerd-<container_id>.scope
```text

**Characteristics:**

- Uses systemd scope units (when systemd cgroup driver is used)
- May use truncated 12-character container IDs
- Integrates with systemd for resource management

#### Kubernetes with Containerd

**Path Pattern:**

```text
/sys/fs/cgroup/<subsystem>/kubepods.slice/kubepods-<qos>.slice/kubepods-<qos>-pod<pod_uid>.slice/cri-containerd-<container_id>.scope
```text

Where `<qos>` is one of:

- `besteffort`: No resource limits
- `burstable`: Some resource limits
- `guaranteed`: CPU and memory limits equal requests

**Example:**

```text
/sys/fs/cgroup/memory/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-pod7c5d8e9a_1234_5678_9abc_def012345678.slice/cri-containerd-abc123def456.scope
```text

**References:**

- [Containerd Cgroup Documentation](https://github.com/containerd/containerd/blob/main/docs/cgroups.md)
- [Kubernetes QoS Classes](https://kubernetes.io/docs/tasks/configure-pod-container/quality-service-pod/)
- [Kubernetes Cgroup Design](https://github.com/kubernetes/design-proposals-archive/blob/main/node/pod-resource-management.md)

### CRI-O

CRI-O is the lightweight container runtime for Kubernetes.

**Path Patterns:**

**Systemd Driver:**

```text
/sys/fs/cgroup/<subsystem>/machine.slice/crio-<container_id>.scope
```text

**Cgroupfs Driver:**

```text
/sys/fs/cgroup/<subsystem>/crio/<container_id>
```text

**Kubernetes Integration:**

```text
/sys/fs/cgroup/<subsystem>/kubepods.slice/kubepods-<qos>.slice/kubepods-<qos>-pod<pod_uid>.slice/crio-<container_id>.scope
```text

**Characteristics:**

- Full 64-character container IDs
- Supports both systemd and cgroupfs drivers
- Optimized for Kubernetes workloads

**References:**

- [CRI-O Documentation](https://cri-o.io/)
- [CRI-O Cgroup Manager](https://github.com/cri-o/cri-o/blob/main/docs/crio.conf.5.md#crioruntimeruntimes-table)

### Podman

Podman supports both rootful and rootless containers with different cgroup organizations.

**Rootful Path Pattern:**

```text
/sys/fs/cgroup/<subsystem>/machine.slice/libpod-<container_id>.scope
```text

**Rootless Path Pattern:**

```text
/sys/fs/cgroup/<subsystem>/user.slice/user-<uid>.slice/user@<uid>.service/user.slice/libpod-<container_id>.scope
```text

**Characteristics:**

- Full 64-character container IDs
- Deep nesting for rootless containers
- Integrates with systemd user sessions

**References:**

- [Podman Rootless Documentation](https://github.com/containers/podman/blob/main/docs/tutorials/rootless_tutorial.md)
- [Podman Cgroup Documentation](https://docs.podman.io/en/latest/markdown/podman-run.1.html#cgroup-manager-manager)

## Detection Algorithm

The Antimetal Agent uses the following algorithm to discover containers:

1. **Identify Cgroup Version**: Check for `/sys/fs/cgroup/cgroup.controllers` (v2) or `/proc/cgroups` (v1)

2. **Scan Known Paths**: For v1, scan these directories under each subsystem:
   - `/sys/fs/cgroup/*/docker/`
   - `/sys/fs/cgroup/*/system.slice/`
   - `/sys/fs/cgroup/*/machine.slice/`
   - `/sys/fs/cgroup/*/crio/`
   - `/sys/fs/cgroup/*/kubepods.slice/`

3. **Extract Container IDs**: Use regex patterns to extract container IDs:

   ```regex
   # Docker/Containerd/CRI-O pattern
   [0-9a-f]{64}|[0-9a-f]{12}
   
   # Systemd scope pattern
   (docker|containerd|crio|libpod)-([0-9a-f]+)\.scope
   ```

4. **Detect Runtime**: Analyze the path structure to determine the runtime:
   - Presence of `docker/` → Docker
   - Presence of `containerd-` → Containerd
   - Presence of `crio-` → CRI-O
   - Presence of `libpod-` → Podman

## Edge Cases and Considerations

### Mixed Runtimes

Systems may run multiple container runtimes simultaneously. The agent must:

- Scan all known paths
- Avoid duplicate detection
- Correctly attribute containers to their runtime

### Custom Cgroup Paths

Some deployments use custom cgroup mount points:

- OpenShift: `/sys/fs/cgroup/` with custom hierarchy
- Flatcar Linux: May use `/sys/fs/cgroup/unified/`
- Custom systemd slice configurations

### Permission Issues

Container discovery requires read access to cgroup filesystem:

- Agent typically needs to run as root or with `CAP_SYS_ADMIN`
- Some paths may be restricted by SELinux/AppArmor

## Testing and Validation

To validate container discovery:

```bash
# List all container cgroups (example)
find /sys/fs/cgroup -name "*.scope" -o -name "docker" -o -name "containerd" | grep -E '[0-9a-f]{12,64}'

# Check specific container
cat /sys/fs/cgroup/memory/docker/<container_id>/memory.usage_in_bytes
```text

## Related Documentation

- [Container-Discovery-v2.md](./Container-Discovery-v2.md) - Cgroup v2 discovery patterns
- [Cgroup-Collectors.md](./Cgroup-Collectors.md) - Resource metric collection from cgroups
- [Runtime-Detection.md](./Runtime-Detection.md) - Container runtime identification

## References

1. [Linux Kernel Cgroup v1 Documentation](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v1/index.html)
2. [systemd Resource Control](https://www.freedesktop.org/software/systemd/man/systemd.resource-control.html)
3. [OCI Runtime Specification](https://github.com/opencontainers/runtime-spec/blob/main/config-linux.md#control-groups)
4. [Kubernetes SIG-Node Cgroup KEP](https://github.com/kubernetes/enhancements/tree/master/keps/sig-node/2254-cgroup-v2)
5. [Docker Engine API - System Info](https://docs.docker.com/engine/api/v1.41/#operation/SystemInfo)
6. [Red Hat Universal Base Image Documentation](https://access.redhat.com/documentation/en-us/red_hat_enterprise_linux/8/html/building_running_and_managing_containers/index)
