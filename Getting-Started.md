# Getting Started

> **⚠️ Note**: This guide is being updated. The Helm deployment method is not yet available. Please see [Building from Source](#building-from-source) for current deployment options.

This guide will help you quickly deploy and integrate with the Antimetal System Agent.

## Prerequisites

- **Kubernetes cluster** (1.19+)
- **kubectl** configured to access your cluster
- **Go 1.21+** (for building from source)
- **Docker or containerd** (for building container images)
- **make** and **kustomize** (for deployment)
- **Antimetal API credentials** (contact support@antimetal.com)

## Quick Start (Helm - Coming Soon)

> **Note**: Helm charts are under development. See [Building from Source](#building-from-source) below for current deployment method.

### 1. Deploy the Agent (Future)

```bash
# Add the Antimetal Helm repository
helm repo add antimetal https://charts.antimetal.com
helm repo update

# Install the agent
helm install antimetal-agent antimetal/system-agent \
  --namespace antimetal-system \
  --create-namespace \
  --set intake.apiKey="YOUR_API_KEY" \
  --set intake.endpoint="intake.antimetal.com:443"
```

## Building from Source

### 1. Clone and Build

```bash
# Clone the repository
git clone https://github.com/antimetal/system-agent.git
cd system-agent

# Generate required code (eBPF types, protobuf, etc.)
make generate

# Build the static binary (required for distroless images)
CGO_ENABLED=0 go build -o agent ./cmd/main.go

# Prepare for Docker build
mkdir -p linux/$(go env GOARCH)
cp agent linux/$(go env GOARCH)/agent

# Build the container image
docker build -t your-registry/antimetal-agent:latest .

# For local K3s/Kind clusters, import the image
# K3s:
docker save your-registry/antimetal-agent:latest | sudo k3s ctr images import -
# Kind:
kind load docker-image your-registry/antimetal-agent:latest

# For remote clusters, push to registry
docker push your-registry/antimetal-agent:latest
```

### 2. Configure and Deploy

```bash
# Set your API key
export ANTIMETAL_API_KEY="YOUR_API_KEY"

# Create namespace
kubectl create namespace antimetal-system

# Create cluster configuration (required)
# Note: The agent may look for this in different namespaces
kubectl create configmap cluster-info \
  --from-literal=cluster-name="my-cluster" \
  --from-literal=region="us-west-2" \
  -n antimetal-system

# If the agent fails with "cluster-info configmap not found", also create in default namespace:
kubectl create configmap cluster-info \
  --from-literal=cluster-name="my-cluster" \
  --from-literal=region="us-west-2" \
  -n default

# Deploy using Kustomize (if make deploy fails due to binary architecture mismatch)
kustomize build config/default | kubectl apply -f -

# Update the deployment with your image and settings
kubectl set image deployment/agent agent=your-registry/antimetal-agent:latest -n antimetal-system

# For local testing, set image pull policy to IfNotPresent
kubectl patch deployment agent -n antimetal-system --type=json -p='[{"op": "replace", "path": "/spec/template/spec/containers/0/imagePullPolicy", "value": "IfNotPresent"}]'

# Add required configuration
kubectl patch deployment agent -n antimetal-system --type=json -p='[
  {"op": "add", "path": "/spec/template/spec/containers/0/args/-", "value": "--intake-api-key='$ANTIMETAL_API_KEY'"},
  {"op": "add", "path": "/spec/template/spec/containers/0/args/-", "value": "--intake-address=intake.antimetal.com:443"}
]'
```

> **Note**: The agent requires cluster configuration to start properly. The exact namespace where the configmap should be created may vary - check the agent logs if it fails to find the configmap.

### 3. Verify Installation

```bash
# Check the agent is running
kubectl get pods -n antimetal-system

# View agent logs
kubectl logs -n antimetal-system -l app=antimetal-agent

# Check agent health
kubectl get pods -n antimetal-system -o jsonpath='{.items[0].status.conditions}' | jq
```

### 3. Monitor Data Flow

The agent immediately begins collecting and streaming data:

- Kubernetes resources (pods, nodes, deployments, etc.)
- Performance metrics (CPU, memory, network, disk)
- Cloud provider metadata (region, instance types)

## Integration Scenarios

### Scenario 1: Basic Monitoring

Just deploy the agent - it automatically discovers and monitors all Kubernetes resources.

### Scenario 2: Custom Metrics Collection

Add custom performance collectors:

```go
// 1. Implement the Collector interface
type CustomCollector struct {
    performance.BaseCollector
}

func (c *CustomCollector) Collect(ctx context.Context) (any, error) {
    // Your collection logic
    return CustomMetrics{...}, nil
}

// 2. Register your collector
func init() {
    performance.Register(MetricTypeCustom, NewCustomCollector)
}
```

### Scenario 3: Cloud Provider Integration

Add support for a new cloud provider:

```go
// 1. Implement the Provider interface
type MyCloudProvider struct{}

func (p *MyCloudProvider) Name() string {
    return "mycloud"
}

func (p *MyCloudProvider) ClusterName(ctx context.Context) (string, error) {
    // Discover cluster name
    return "prod-cluster", nil
}

func (p *MyCloudProvider) Region(ctx context.Context) (string, error) {
    // Discover region
    return "us-west-2", nil
}

// 2. Register in the provider factory
```

### Scenario 4: Data Processing Integration

Subscribe to resource events:

```go
// Subscribe to specific resource types
store := agent.ResourceStore()
events := store.Subscribe(&TypeDescriptor{
    Group:   "v1",
    Version: "v1", 
    Kind:    "Pod",
})

// Process events
for event := range events {
    switch event.Type {
    case EventTypeAdd:
        // New pod created
    case EventTypeUpdate:
        // Pod updated
    case EventTypeDelete:
        // Pod deleted
    }
}
```

## Configuration Options

### Essential Configuration

```yaml
# values.yaml
intake:
  apiKey: "YOUR_API_KEY"
  endpoint: "intake.antimetal.com:443"
  batchSize: 100
  batchInterval: "10s"

agent:
  logLevel: "info"
  leaderElection: true

performance:
  enabled: true
  interval: "60s"
  collectors:
    - cpu
    - memory
    - network
    - disk

cloudProvider:
  autoDetect: true
```

### Advanced Configuration

See [Configuration Guide](Configuration-Guide) for all options.

## Local Development

### Using KIND

```bash
# Create a local cluster
make cluster

# Build and load the agent
make build-and-load-image

# Deploy to KIND
make deploy

# View logs
kubectl logs -n antimetal-system -l app=antimetal-agent -f
```

### Using Docker Compose

```yaml
version: '3.8'
services:
  agent:
    image: antimetal/system-agent:latest
    environment:
      - INTAKE_API_KEY=test-key
      - INTAKE_ENDPOINT=localhost:50051
      - LOG_LEVEL=debug
    volumes:
      - /proc:/host/proc:ro
      - /sys:/host/sys:ro
```

## Monitoring the Agent

### Metrics

The agent exposes Prometheus metrics on port 8080:

```bash
# Port-forward to access metrics
kubectl port-forward -n antimetal-system svc/antimetal-agent-metrics 8080:8080

# View metrics
curl http://localhost:8080/metrics
```

Key metrics:

- `antimetal_resources_total` - Total resources by type
- `antimetal_intake_batches_sent` - Batches sent to intake
- `antimetal_intake_stream_health` - Stream connection health
- `antimetal_collector_duration_seconds` - Collector execution time

### Health Checks

```bash
# Liveness probe
curl http://localhost:8080/healthz

# Readiness probe  
curl http://localhost:8080/readyz
```

## Troubleshooting Quick Tips

### Agent Not Starting

```bash
# Check events
kubectl describe pod -n antimetal-system -l app=antimetal-agent

# Common issues:
# - Invalid API key
# - Network connectivity to intake service
# - Insufficient RBAC permissions
```

### No Data Flowing

```bash
# Check intake worker logs
kubectl logs -n antimetal-system -l app=antimetal-agent | grep intake

# Verify connectivity
kubectl exec -n antimetal-system -it deployment/antimetal-agent -- \
  wget -O- https://intake.antimetal.com/health
```

### High Memory Usage

```bash
# Check resource usage
kubectl top pod -n antimetal-system

# Adjust batch settings in values.yaml:
intake:
  batchSize: 50  # Reduce batch size
  batchInterval: "5s"  # Send more frequently
```

## Next Steps

- [Architecture Overview](Architecture-Overview) - Understand the system design
- [Configuration Guide](Configuration-Guide) - Detailed configuration options
- [Custom Collectors](Custom-Collectors) - Build your own metrics collectors
- [API Reference](API-Reference) - Complete API documentation

## Troubleshooting

### Common Issues

#### 1. Build Errors

**eBPF compilation errors**
```
undefined: ExecsnoopEvent
```
**Solution**: Run `make generate` before building to generate eBPF types.

**Binary not found in container**
```
exec /agent: no such file or directory
```
**Solution**: Ensure you're building a static binary with `CGO_ENABLED=0`.

#### 2. Deployment Issues

**ImagePullBackOff in K3s/Kind**
```
Warning  Failed     22s   kubelet  Error: ImagePullBackOff
```
**Solution**: Import the image into your local cluster:
```bash
# K3s
docker save your-image:tag | sudo k3s ctr images import -

# Kind
kind load docker-image your-image:tag
```

**Pod CrashLoopBackOff**
```
Error: configmaps "cluster-info" not found
```
**Solution**: The agent looks for cluster configuration in a configmap. The namespace where it looks may vary:
```bash
# First, ensure the namespace exists
kubectl create ns antimetal-system

# Create in antimetal-system namespace
kubectl create configmap cluster-info \
  --from-literal=cluster-name="my-cluster" \
  --from-literal=region="us-west-2" \
  -n antimetal-system

# If still failing, also create in default namespace
kubectl create configmap cluster-info \
  --from-literal=cluster-name="my-cluster" \
  --from-literal=region="us-west-2" \
  -n default

# Alternative: Pass cluster name directly as argument
kubectl patch deployment agent -n antimetal-system --type=json -p='[
  {"op": "add", "path": "/spec/template/spec/containers/0/args/-", "value": "--kubernetes-provider-eks-cluster-name=my-cluster"}
]'
```

#### 3. Missing Dependencies

**bpftool not found**
```
Error: bpftool is required to generate vmlinux.h
```
**Solution**: Install kernel development tools:
```bash
# Ubuntu/Debian
sudo apt-get install linux-tools-common linux-tools-generic

# Or skip eBPF features
make build NO_EBPF=1
```

### Build Requirements

For full functionality including eBPF collectors:
- Go 1.21+ (1.22+ recommended)
- Docker or Podman
- make, gcc, git
- Linux kernel headers
- bpftool (for eBPF)

For basic functionality:
- Go 1.21+
- Docker
- make

### Verifying Your Setup

1. **Check the agent is running**:
```bash
kubectl get pods -n antimetal-system
kubectl logs -n antimetal-system -l app=antimetal-agent
```

2. **Check metrics endpoint**:
```bash
kubectl port-forward -n antimetal-system svc/metrics-service 8443:8443
curl -k https://localhost:8443/metrics
```

3. **Verify cloud provider detection**:
```bash
kubectl logs -n antimetal-system -l app=antimetal-agent | grep -i "provider"
```

## Getting Access

To obtain Antimetal API credentials:
1. Contact support@antimetal.com
2. Provide your organization details and use case
3. You'll receive your API key and endpoint configuration

**Note**: The agent requires a valid API key to connect to the intake service. Without it, the agent may fail to start or will be unable to send data.

## Getting Help

- **Documentation**: This wiki
- **Issues**: [GitHub Issues](https://github.com/antimetal/system-agent/issues)
- **Support**: support@antimetal.com
- **Community**: [Discussions](https://github.com/antimetal/system-agent/discussions)

---

*Ready to dive deeper? Check out the [Architecture Overview](Architecture-Overview) -->*
