# Deployment Modes

## Overview

The Antimetal System Agent supports two primary deployment modes to accommodate different infrastructure environments:

1. **Kubernetes Mode** (default) - Full integration with Kubernetes clusters
2. **Standalone Mode** - Direct deployment on bare metal servers, VMs, or any Linux environment

The deployment mode is controlled by the `--enable-kubernetes-controller` flag, which defaults to `true` for backward compatibility with existing deployments.

## Kubernetes Mode (Default)

### Overview

Kubernetes mode provides full integration with Kubernetes clusters, monitoring resources, collecting metrics, and streaming data to the Antimetal platform. This is the default and most common deployment mode.

### Enabled Components

When running in Kubernetes mode (`--enable-kubernetes-controller=true`), the following components are active:

| Component | Purpose |
|-----------|---------|
| **Kubernetes Controller** | Watches and reconciles K8s resources (Pods, Nodes, Services, etc.) |
| **Kubernetes Intake Worker** | Streams K8s resource changes to Antimetal platform |
| **Leader Election** | Ensures only one active controller per cluster |
| **Performance Manager** | Collects system and container metrics |
| **Container Manager** | Monitors container runtime metrics via cgroups |
| **Resource Store** | Maintains local state of resources |
| **Health Endpoints** | Provides readiness and liveness probes |

### Configuration

```bash
# Default Kubernetes mode (explicit)
./system-agent \
  --intake-api-key="your-api-key" \
  --enable-kubernetes-controller=true \
  --kubernetes-provider=eks \
  --leader-elect=true

# Or simply (since --enable-kubernetes-controller defaults to true)
./system-agent --intake-api-key="your-api-key"
```

### Deployment Method

Typically deployed as a DaemonSet in Kubernetes:

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: antimetal-agent
  namespace: antimetal-system
spec:
  template:
    spec:
      containers:
      - name: system-agent
        image: antimetal/system-agent:latest
        args:
          - --intake-api-key=$(INTAKE_API_KEY)
          - --enable-kubernetes-controller=true  # Optional, this is the default
```

## Standalone Mode

### Overview

Standalone mode allows the System Agent to run directly on Linux systems without Kubernetes dependencies. This mode is ideal for:

- Bare metal servers
- Virtual machines (EC2, GCE, Azure VMs)
- Edge computing devices
- Development and testing environments
- Legacy infrastructure monitoring

### Enabled Components

When running in standalone mode (`--enable-kubernetes-controller=false`), the following components are active:

| Component | Purpose |
|-----------|---------|
| **Hardware Manager** | Collects system-level metrics (CPU, memory, disk, network) |
| **Container Manager** | Monitors Docker/containerd containers via cgroups |
| **Instance Intake Worker** | Streams metrics to Antimetal platform |
| **Resource Store** | Maintains local state |
| **Performance Collectors** | Gathers detailed performance data |
| **Health Endpoints** | Provides health check endpoints |

### Disabled Components

The following components are disabled in standalone mode:

- Kubernetes controller
- Kubernetes intake worker
- Leader election
- Kubernetes resource watching
- K8s RBAC and service accounts

### Configuration

```bash
# Standalone mode for bare metal or VM
./system-agent \
  --intake-api-key="your-api-key" \
  --enable-kubernetes-controller=false \
  --data-directory="/var/lib/antimetal" \
  --hardware-update-interval=5m \
  --metrics-bind-address=":8080" \
  --health-probe-bind-address=":8081"
```

### Deployment Methods

#### Systemd Service (Recommended for Production)

```ini
# /etc/systemd/system/antimetal-agent.service
[Unit]
Description=Antimetal System Agent
After=network.target

[Service]
Type=simple
User=antimetal
ExecStart=/usr/local/bin/system-agent \
  --intake-api-key=${INTAKE_API_KEY} \
  --enable-kubernetes-controller=false \
  --data-directory=/var/lib/antimetal
Restart=always
RestartSec=10
Environment="HOST_PROC=/proc"
Environment="HOST_SYS=/sys"
Environment="HOST_DEV=/dev"

[Install]
WantedBy=multi-user.target
```

#### Docker Container

```bash
docker run -d \
  --name antimetal-agent \
  --privileged \
  --network host \
  --pid host \
  -v /proc:/host/proc:ro \
  -v /sys:/host/sys:ro \
  -v /dev:/host/dev:ro \
  -v /var/lib/antimetal:/var/lib/antimetal \
  -e HOST_PROC=/host/proc \
  -e HOST_SYS=/host/sys \
  -e HOST_DEV=/host/dev \
  antimetal/system-agent:latest \
  --intake-api-key="your-api-key" \
  --enable-kubernetes-controller=false
```

#### Direct Binary Execution

```bash
# Download and install
wget https://github.com/antimetal/system-agent/releases/latest/download/system-agent-linux-amd64
chmod +x system-agent-linux-amd64
sudo mv system-agent-linux-amd64 /usr/local/bin/system-agent

# Run directly
sudo /usr/local/bin/system-agent \
  --intake-api-key="your-api-key" \
  --enable-kubernetes-controller=false
```

## Feature Comparison

| Feature | Kubernetes Mode | Standalone Mode |
|---------|----------------|-----------------|
| **Kubernetes Resource Monitoring** | ✅ | ❌ |
| **System Metrics Collection** | ✅ | ✅ |
| **Container Monitoring** | ✅ | ✅ |
| **eBPF Collectors** | ✅ | ✅ |
| **Hardware Discovery** | ✅ | ✅ |
| **Leader Election** | ✅ | ❌ |
| **Auto-discovery of Cluster** | ✅ | N/A |
| **Cgroup Metrics** | ✅ | ✅ |
| **Health Endpoints** | ✅ | ✅ |
| **Prometheus Metrics** | ✅ | ✅ |
| **Resource Store** | ✅ | ✅ |
| **gRPC Streaming** | ✅ | ✅ |

## Migration Between Modes

### From Kubernetes to Standalone

To migrate an existing Kubernetes deployment to standalone mode:

1. Export configuration from Kubernetes deployment
2. Install agent binary on target system
3. Configure with `--enable-kubernetes-controller=false`
4. Start agent with appropriate permissions

### From Standalone to Kubernetes

To migrate from standalone to Kubernetes mode:

1. Create Kubernetes manifests (DaemonSet, ConfigMap, etc.)
2. Remove `--enable-kubernetes-controller=false` flag (or set to `true`)
3. Deploy to Kubernetes cluster
4. Verify leader election and resource discovery

## Performance Considerations

### Kubernetes Mode

- **Resource Usage**: ~50MB RAM for controller + metrics
- **CPU**: < 1% baseline, spikes during reconciliation
- **Network**: Continuous streaming to intake service
- **Storage**: Optional persistent storage for resource cache

### Standalone Mode

- **Resource Usage**: ~30MB RAM (no K8s controller overhead)
- **CPU**: < 0.5% baseline for metrics collection
- **Network**: Periodic metric uploads
- **Storage**: Optional persistent storage for metrics buffer

## Troubleshooting

### Common Issues in Kubernetes Mode

**Issue**: Leader election failing
```bash
# Check leader election status
kubectl logs -n antimetal-system deployment/antimetal-agent | grep leader

# Solution: Ensure RBAC permissions are correct
kubectl apply -f config/rbac/
```

**Issue**: Resources not being discovered
```bash
# Verify controller is running
kubectl get pods -n antimetal-system

# Check RBAC permissions
kubectl auth can-i list pods --as system:serviceaccount:antimetal-system:antimetal-agent
```

### Common Issues in Standalone Mode

**Issue**: Permission denied accessing /proc or /sys
```bash
# Solution: Run with appropriate permissions
sudo ./system-agent --enable-kubernetes-controller=false

# Or add user to required groups
sudo usermod -a -G docker antimetal
```

**Issue**: Container metrics not available
```bash
# Verify cgroup version
cat /proc/filesystems | grep cgroup

# Check container runtime
docker info | grep "Cgroup"
```

## Best Practices

### Kubernetes Mode

1. Always use leader election in multi-node clusters
2. Configure appropriate resource limits in DaemonSet
3. Use node selectors for specific node monitoring
4. Enable persistent storage for resource cache

### Standalone Mode

1. Use systemd for automatic restarts
2. Configure log rotation for long-running deployments
3. Monitor agent health via metrics endpoint
4. Secure API key using environment variables or secrets

## Configuration Examples

### Minimal Standalone Configuration

```bash
# Bare minimum for standalone mode
./system-agent \
  --intake-api-key="key" \
  --enable-kubernetes-controller=false
```

### Full-Featured Standalone Configuration

```bash
./system-agent \
  --intake-api-key="key" \
  --enable-kubernetes-controller=false \
  --data-directory="/var/lib/antimetal" \
  --hardware-update-interval=5m \
  --metrics-bind-address=":8080" \
  --health-probe-bind-address=":8081" \
  --zap-log-level=info \
  --zap-encoder=json \
  --intake-address="custom.intake.example.com:443"
```

### Hybrid Environment

For environments with both Kubernetes and standalone deployments:

```yaml
# Kubernetes nodes (DaemonSet)
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: antimetal-agent-k8s
spec:
  template:
    spec:
      containers:
      - name: agent
        args: ["--enable-kubernetes-controller=true"]

# Standalone nodes (managed separately)
# Deploy using configuration management tools like Ansible, Puppet, or Chef
```

## Next Steps

- [Configuration Guide](Configuration-Guide) - Detailed configuration options
- [Performance Collectors](Performance-Collectors) - Available metrics collectors
- [Container Monitoring](Container-Monitoring) - Container metrics collection
- [Architecture Overview](Architecture-Overview) - System architecture details