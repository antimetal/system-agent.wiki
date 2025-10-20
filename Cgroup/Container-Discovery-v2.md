# Container Discovery via Cgroup v2

## Overview

Cgroup v2 introduces a unified hierarchy that simplifies container discovery compared to v1, but container runtimes still organize their cgroups differently. This document explains how the Antimetal Agent discovers containers in cgroup v2 environments.

## Background: Cgroup v2 Unified Hierarchy

Cgroup v2 uses a single unified hierarchy for all controllers, unlike v1's per-controller hierarchies. This simplification offers several advantages:

- Single location to scan for containers
- Consistent view across all resource controllers
- Better systemd integration with delegation

**Key References:**

- [Linux Kernel Cgroup v2 Documentation](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html)
- [systemd and cgroup v2](https://systemd.io/CGROUP_DELEGATION/)

## Key Differences from Cgroup v1

| Aspect | Cgroup v1 | Cgroup v2 |
|--------|-----------|-----------|
| Hierarchy | Multiple (per-controller) | Single unified |
| Mount Point | `/sys/fs/cgroup/<controller>/` | `/sys/fs/cgroup/` |
| Controllers File | N/A | `cgroup.controllers` |
| Delegation | Complex | Built-in with `cgroup.subtree_control` |
| Systemd Integration | Optional | Native |

## Container Runtime Patterns in Cgroup v2

### Docker

Docker's cgroup v2 organization depends on the cgroup driver configuration.

**Cgroupfs Driver:**

```text
/sys/fs/cgroup/docker/<container_id>/
```text

**Systemd Driver:**

```text
/sys/fs/cgroup/system.slice/docker-<container_id>.scope/
```text

**Example:**

```text
# Cgroupfs
/sys/fs/cgroup/docker/e4b6c2d8a9f3b7c1d2e3f4a5b6c7d8e9/

# Systemd
/sys/fs/cgroup/system.slice/docker-e4b6c2d8a9f3b7c1d2e3f4a5b6c7d8e9.scope/
```text

**References:**

- [Docker Cgroup v2 Support](https://github.com/moby/moby/issues/40846)
- [Docker systemd Driver](https://docs.docker.com/config/containers/runmetrics/#control-groups)

### Containerd with Kubernetes

Kubernetes with containerd creates a complex hierarchy for QoS management.

**Path Pattern:**

```text
/sys/fs/cgroup/kubepods.slice/kubepods-<qos>.slice/kubepods-<qos>-pod<pod_uid>.slice/<runtime>-<container_id>.scope/
```text

**QoS Classes Structure:**

```text
/sys/fs/cgroup/
├── kubepods.slice/
│   ├── kubepods-besteffort.slice/
│   │   └── kubepods-besteffort-pod<uid>.slice/
│   │       └── cri-containerd-<container_id>.scope/
│   ├── kubepods-burstable.slice/
│   │   └── kubepods-burstable-pod<uid>.slice/
│   │       └── cri-containerd-<container_id>.scope/
│   └── kubepods-guaranteed.slice/
│       └── kubepods-guaranteed-pod<uid>.slice/
│           └── cri-containerd-<container_id>.scope/
```text

**Real Example:**

```text
/sys/fs/cgroup/kubepods.slice/kubepods-burstable.slice/kubepods-burstable-podd0e4f6a8_9e5c_4d64_b550_3f31c68e99a2.slice/cri-containerd-4b5c8d9a6f7e3b2c1d0e9f8a7b6c5d4e3f2a1b0c.scope/
```text

**References:**

- [Kubernetes Cgroup v2 GA](https://kubernetes.io/blog/2022/08/31/cgroupv2-ga-1-25/)
- [KEP-2254: Cgroup v2](https://github.com/kubernetes/enhancements/blob/master/keps/sig-node/2254-cgroup-v2/README.md)
- [Kubernetes Node Resource Managers](https://kubernetes.io/docs/concepts/policy/resource-quotas/#resource-quota-per-priorityclass)

### CRI-O

CRI-O's cgroup v2 support is optimized for Kubernetes.

**Standalone:**

```text
/sys/fs/cgroup/machine.slice/crio-<container_id>.scope/
```text

**With Kubernetes:**

```text
/sys/fs/cgroup/kubepods.slice/kubepods-<qos>.slice/kubepods-<qos>-pod<pod_uid>.slice/crio-<container_id>.scope/
```text

**Characteristics:**

- Full container ID (64 hex characters)
- Conmon (container monitor) process in same cgroup
- Supports cgroup v2 specific features like PSI (Pressure Stall Information)

**References:**

- [CRI-O Cgroup v2 Documentation](https://github.com/cri-o/cri-o/blob/main/tutorials/cgroup-v2.md)
- [CRI-O Kubernetes Integration](https://cri-o.io/#what-is-cri-o)

### Podman

Podman has different patterns for rootful vs rootless containers.

**Rootful Containers:**

```text
/sys/fs/cgroup/machine.slice/libpod-<container_id>.scope/
```text

**Rootless Containers:**

```text
/sys/fs/cgroup/user.slice/user-<uid>.slice/user@<uid>.service/user.slice/libpod-<container_id>.scope/
```text

**Example Rootless Path:**

```text
/sys/fs/cgroup/user.slice/user-1000.slice/user@1000.service/user.slice/libpod-8f3b7c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b.scope/
```text

**Characteristics:**

- Uses systemd user sessions for rootless
- Supports delegation for rootless containers
- Full compatibility with systemd resource controls

**References:**

- [Podman Rootless Cgroup v2](https://www.redhat.com/sysadmin/podman-features-2)
- [Podman and systemd](https://docs.podman.io/en/latest/markdown/podman-systemd.unit.5.html)

### Systemd-nspawn

Systemd-nspawn containers appear as machine slices.

**Path Pattern:**

```text
/sys/fs/cgroup/machine.slice/machine-<name>.scope/
```text

**Example:**

```text
/sys/fs/cgroup/machine.slice/machine-mycontainer.scope/
```text

**References:**

- [systemd-nspawn Documentation](https://www.freedesktop.org/software/systemd/man/systemd-nspawn.html)
- [systemd Machine Manager](https://www.freedesktop.org/software/systemd/man/systemd-machined.service.html)

## Cgroup v2 Specific Features

### Controllers File

Each cgroup directory contains control files:

```bash
# List available controllers
cat /sys/fs/cgroup/cgroup.controllers
# Output: cpu memory pids io rdma

# List controllers enabled for children
cat /sys/fs/cgroup/docker/<container_id>/cgroup.subtree_control
# Output: cpu memory pids
```text

### Delegation

Cgroup v2 has proper delegation support:

```bash
# Check if cgroup is delegated
cat /sys/fs/cgroup/docker/<container_id>/cgroup.type
# Output: "domain" (delegated) or "normal"
```text

### Pressure Stall Information (PSI)

Cgroup v2 provides PSI metrics:

```bash
# CPU pressure
cat /sys/fs/cgroup/docker/<container_id>/cpu.pressure

# Memory pressure
cat /sys/fs/cgroup/docker/<container_id>/memory.pressure

# IO pressure
cat /sys/fs/cgroup/docker/<container_id>/io.pressure
```text

**References:**

- [PSI - Pressure Stall Information](https://www.kernel.org/doc/html/latest/accounting/psi.html)
- [Facebook's PSI Blog Post](https://facebookmicrosites.github.io/psi/)

## Detection Algorithm for Cgroup v2

```python
def discover_containers_v2(base_path="/sys/fs/cgroup"):
    containers = []
    
    # Walk the unified hierarchy
    for root, dirs, files in os.walk(base_path):
        # Skip root and init.scope
        if root == base_path or "init.scope" in root:
            continue
            
        # Check for container patterns
        path_parts = root.split('/')
        
        # Extract container ID from various patterns
        container_id = extract_container_id(path_parts[-1])
        
        if container_id:
            # Verify it's actually a container cgroup
            if os.path.exists(os.path.join(root, "cgroup.controllers")):
                runtime = detect_runtime_from_path(root)
                containers.append({
                    "id": container_id,
                    "runtime": runtime,
                    "cgroup_path": root
                })
    
    return containers
```text

## Migration from Cgroup v1 to v2

Systems migrating from v1 to v2 need to consider:

1. **Unified Hierarchy**: All controllers in one tree
2. **No Hybrid Mode**: v2 doesn't support v1-style hierarchies
3. **Systemd Requirement**: systemd 244+ for full v2 support
4. **Runtime Support**: Ensure container runtime supports v2

**Migration Checklist:**

- [ ] Kernel 4.15+ (5.2+ recommended)
- [ ] systemd 244+ (247+ recommended)
- [ ] Container runtime with v2 support
- [ ] Update monitoring tools for v2 paths

**References:**

- [Red Hat Cgroup v2 Migration Guide](https://access.redhat.com/documentation/en-us/red_hat_enterprise_linux/8/html/managing_monitoring_and_updating_the_kernel/using-cgroups-v2-to-control-distribution-of-resources_managing-monitoring-and-updating-the-kernel)
- [Ubuntu Cgroup v2 Migration](https://ubuntu.com/blog/ubuntu-21-10-cgroups-v2-by-default)

## Testing and Validation

### Check Cgroup v2 Status

```bash
# Check if cgroup v2 is mounted
mount | grep cgroup2

# Check available controllers
cat /sys/fs/cgroup/cgroup.controllers

# Find all container cgroups
find /sys/fs/cgroup -name "*.scope" -type d | grep -E "(docker|containerd|crio|libpod)"
```text

### Verify Container Detection

```bash
# List running containers (Docker)
docker ps --format "table {{.ID}}\t{{.Names}}"

# Check corresponding cgroup
ls -la /sys/fs/cgroup/system.slice/ | grep docker

# Verify container cgroup exists
test -d /sys/fs/cgroup/system.slice/docker-<container_id>.scope && echo "Found"
```text

## Performance Considerations

Cgroup v2 offers better performance for container discovery:

| Operation | Cgroup v1 | Cgroup v2 |
|-----------|-----------|-----------|
| Full Scan | O(n × m) where m = controllers | O(n) |
| Memory Usage | Higher (multiple hierarchies) | Lower (single hierarchy) |
| Lock Contention | Per-controller locks | Single hierarchy lock |
| File Descriptors | Multiple per container | Single per container |

## Common Issues and Solutions

### Issue: Containers Not Detected

**Symptoms:** Agent doesn't find running containers

**Solutions:**

1. Verify cgroup v2 is mounted: `mount | grep cgroup2`
2. Check agent has read permissions: `ls -la /sys/fs/cgroup/`
3. Ensure runtime uses v2: `docker info | grep "Cgroup Version"`

### Issue: Hybrid Mode Confusion

**Symptoms:** Some controllers in v1, others in v2

**Solution:** Fully migrate to v2:

```bash
# Add systemd.unified_cgroup_hierarchy=1 to kernel cmdline
# Reboot system
```text

### Issue: Permission Denied

**Symptoms:** Cannot read cgroup files

**Solutions:**

1. Run agent with appropriate capabilities: `CAP_SYS_ADMIN`
2. Check SELinux/AppArmor policies
3. Ensure proper systemd delegation

## Related Documentation

- [Container-Discovery.md](./Container-Discovery.md) - Cgroup v1 discovery patterns
- [Cgroup-Collectors.md](./Cgroup-Collectors.md) - Collecting metrics from cgroups
- [Runtime-Detection.md](./Runtime-Detection.md) - Identifying container runtimes
- [Performance-Monitoring.md](../Performance-Monitoring.md) - Using cgroup metrics

## References

1. [Linux Kernel Cgroup v2 Documentation](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html)
2. [systemd Cgroup v2 Documentation](https://systemd.io/CGROUP_DELEGATION/)
3. [Kubernetes Cgroup v2 GA Announcement](https://kubernetes.io/blog/2022/08/31/cgroupv2-ga-1-25/)
4. [OCI Runtime Spec - Linux Container Configuration](https://github.com/opencontainers/runtime-spec/blob/main/config-linux.md)
5. [Red Hat Enterprise Linux 8 - Using Control Groups](https://access.redhat.com/documentation/en-us/red_hat_enterprise_linux/8/html/managing_monitoring_and_updating_the_kernel/assembly_using-cgroups-v2-to-control-distribution-of-resources_managing-monitoring-and-updating-the-kernel)
6. [LWN.net - Control Groups v2](https://lwn.net/Articles/679786/)
7. [Facebook's Resource Control at Scale](https://engineering.fb.com/2018/07/10/data-infrastructure/resource-control/)
8. [CNCF - Container Runtime Interface](https://github.com/kubernetes/cri-api)
9. [Podman Blog - Rootless Containers with cgroup v2](https://podman.io/blogs/2019/10/29/podman-crun-f31.html)
10. [Docker GitHub - Cgroup v2 Support Tracking](https://github.com/moby/moby/issues/40846)
