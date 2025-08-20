# Cgroup Testing Guide

This guide covers testing cgroup collectors in development and production environments.

## Quick Test

The project includes automated test scripts that validate:
- Container discovery across different runtimes
- Metric collection from cgroup files
- Compatibility with both cgroup v1 and v2

## Manual Testing Steps

### 1. Verify Cgroup Version
```bash
# Check cgroup version
mount | grep cgroup

# For v2, check unified hierarchy
ls /sys/fs/cgroup/cgroup.controllers

# For v1, check subsystems
ls /sys/fs/cgroup/
```

### 2. Test Container Discovery
```bash
# List running containers
docker ps

# Verify cgroup paths exist
ls /sys/fs/cgroup/*/docker/
ls /sys/fs/cgroup/*/containerd/
```

### 3. Validate Metrics Collection

Start a test container:
```bash
docker run -d --name test-container \
  --memory="256m" \
  --cpus="0.5" \
  nginx
```

Verify metrics are available:
```bash
# CPU metrics
cat /sys/fs/cgroup/cpu.stat

# Memory metrics  
cat /sys/fs/cgroup/memory.current
cat /sys/fs/cgroup/memory.max
```

### 4. KIND Cluster Testing

Test in a local Kubernetes environment:
```bash
# Create KIND cluster
make cluster

# Deploy agent
make deploy

# Check agent logs
kubectl logs -n antimetal-system deployment/agent
```

## Test Scenarios

### Basic Functionality
1. Container detection
2. Metrics collection
3. Runtime compatibility

### Edge Cases
1. Missing permissions
2. Incomplete cgroup mounts
3. Container restarts
4. High container churn

### Performance Testing
1. Many containers (100+)
2. Rapid container creation/deletion
3. Memory pressure scenarios

## Troubleshooting

### No Containers Detected
- Check cgroup mount: `mount | grep cgroup`
- Verify paths: `ls -la /sys/fs/cgroup/`
- Check permissions: `ls -la /sys/fs/cgroup/*/`

### Missing Metrics
- Verify controller enabled: `cat /sys/fs/cgroup/cgroup.controllers`
- Check specific files exist
- Review agent logs for errors

### Permission Errors
- Ensure agent has read access to `/sys`
- Check SecurityContext in deployment
- Verify volume mounts are correct

## Validation Checklist

- [ ] Cgroup version correctly detected
- [ ] All running containers discovered
- [ ] CPU metrics collected
- [ ] Memory metrics collected
- [ ] No permission errors in logs
- [ ] Metrics update at expected intervals
- [ ] Graceful handling of missing files