# Cgroup Compatibility Guide

This guide outlines the compatibility matrix for cgroup collectors across different environments.

## Cgroup Version Support

| Version | Status | Notes |
|---------|--------|-------|
| cgroup v2 | ✅ Fully Supported | Preferred, unified hierarchy |
| cgroup v1 | ✅ Fully Supported | Legacy, separate hierarchies |

## Container Runtime Compatibility

| Runtime | cgroup v1 | cgroup v2 | Notes |
|---------|-----------|-----------|-------|
| Docker | ✅ | ✅ | 20.10+ recommended for v2 |
| containerd | ✅ | ✅ | 1.4+ for full v2 support |
| CRI-O | ✅ | ✅ | Native v2 support |
| Podman | ✅ | ✅ | Rootless mode supported |

## Kubernetes Compatibility

| Version | Support | Notes |
|---------|---------|-------|
| 1.25+ | ✅ Full | cgroup v2 GA |
| 1.21-1.24 | ✅ Full | cgroup v2 beta |
| 1.19-1.20 | ✅ v1 only | Limited v2 support |

## Linux Kernel Requirements

| Feature | Minimum Kernel | Recommended |
|---------|---------------|-------------|
| cgroup v1 | 2.6.24+ | 4.4+ |
| cgroup v2 | 4.5+ | 5.8+ |
| PSI metrics | 4.20+ | 5.8+ |

## Detection Strategy

The collectors automatically detect the cgroup version by:
1. Checking for `/sys/fs/cgroup/cgroup.controllers` (v2 indicator)
2. Examining the mount type of `/sys/fs/cgroup`
3. Falling back to v1 if v2 detection fails

## Common Issues

### Permission Denied
- Ensure the agent has read access to `/sys/fs/cgroup`
- Some metrics may require CAP_SYS_ADMIN capability

### Missing Metrics
- PSI (Pressure Stall Information) requires kernel 4.20+
- Some v2 controllers may be disabled by default

### Path Variations
Different distributions may mount cgroups at:
- `/sys/fs/cgroup` (standard)
- `/cgroup` (older systems)
- Custom locations (check `/proc/mounts`)