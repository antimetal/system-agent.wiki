# Getting Started

This guide will help you quickly deploy and integrate with the Antimetal System Agent.

## Prerequisites

- **Kubernetes cluster** (1.19+)
- **kubectl** configured to access your cluster
- **Antimetal API credentials** (contact support@antimetal.com)

## Quick Start

### 1. Deploy the Agent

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

### 2. Verify Installation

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

## Getting Help

- **Documentation**: This wiki
- **Issues**: [GitHub Issues](https://github.com/antimetal/system-agent/issues)
- **Support**: support@antimetal.com
- **Community**: [Discussions](https://github.com/antimetal/system-agent/discussions)

---

*Ready to dive deeper? Check out the [Architecture Overview](Architecture-Overview) →*
