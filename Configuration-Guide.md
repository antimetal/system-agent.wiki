# Configuration Guide

The Antimetal System Agent is configured exclusively through command-line flags and a limited set of environment variables. This guide covers all available configuration options and common deployment scenarios.

## Configuration Methods

The System Agent uses the following configuration methods:

1. **Command-line flags** - Primary configuration method
2. **Environment variables** - Limited set for container path mapping and node identification
3. **Default values** - Built-in defaults for all flags

> **Note**: The System Agent does **not** support YAML configuration files. All configuration is done through CLI flags.

## Command-Line Flags

### Core Configuration

```bash
# Intake Service Configuration
--intake-address string         # Address of the intake service (default: "intake.antimetal.com:443")
--intake-api-key string         # API key for authentication (REQUIRED)
--intake-secure                 # Use TLS for intake connection (default: true)

# Data Storage
--data-directory string         # Directory for persistent data (default: "/var/lib/antimetal")
                               # Set to empty string for in-memory mode

# Stream Management
--max-stream-age duration       # Maximum age before stream reset (default: 10m)
```

### Kubernetes Configuration

```bash
# Kubernetes Controller
--enable-kubernetes-controller  # Enable Kubernetes mode (default: true)
                               # Set to false for standalone mode (bare metal/VMs)
--kubeconfig string             # Path to kubeconfig (only for out-of-cluster)
--leader-elect                  # Enable leader election (default: true)

# Provider Configuration
--kubernetes-provider string    # Provider type: eks, gke, aks, kind (default: "kind")

# EKS-Specific Configuration
--kubernetes-provider-eks-autodiscover       # Auto-discover EKS cluster name (default: true)
--kubernetes-provider-eks-cluster-name string # EKS cluster name (override autodiscovery)
--kubernetes-provider-eks-region string      # AWS region for EKS cluster
--kubernetes-provider-eks-account-id string  # AWS account ID for EKS cluster
```

### Performance Monitoring

```bash
# Hardware Discovery
--hardware-update-interval duration  # Hardware topology update interval (default: 5m)
```

### Observability

```bash
# Metrics Server
--metrics-bind-address string   # Metrics endpoint address (default: ":8080")
                                # Set to "0" to disable
--metrics-secure                # Serve metrics over HTTPS
--metrics-cert-dir string       # Directory for metrics TLS certificates
--metrics-cert-name string      # TLS certificate filename
--metrics-key-name string       # TLS key filename

# Health Probes
--health-probe-bind-address string  # Health probe address (default: ":8081")
                                    # Set to "0" to disable

# Profiling (Development)
--pprof-address string          # pprof server address (default: "0" - disabled)
                               # Example: ":6060" to enable

# HTTP/2
--enable-http2                  # Enable HTTP/2 for metrics and webhooks
```

### Logging Configuration

```bash
# Zap Logger Configuration
--zap-devel                     # Enable development mode (console output, debug level)
--zap-encoder string            # Log encoding: 'json' or 'console'
--zap-log-level string          # Log level: 'debug', 'info', 'error', or integer
--zap-stacktrace-level string   # When to capture stack traces: 'info', 'error', 'panic'
--zap-time-encoding string      # Time format: 'epoch', 'millis', 'nano', 'iso8601', 
                               # 'rfc3339', 'rfc3339nano' (default: 'epoch')
```

## Environment Variables

The System Agent uses a limited set of environment variables, primarily for container deployments:

### Container Path Mapping

These variables map host filesystem paths into the container:

```bash
# Required for containerized deployments
export HOST_PROC="/host/proc"  # Map host /proc into container
export HOST_SYS="/host/sys"    # Map host /sys into container
export HOST_DEV="/host/dev"    # Map host /dev into container
```

### Node Identification

```bash
export NODE_NAME="node-name"   # Kubernetes node name (usually set by Downward API)
```

### Development/Debug

```bash
export ANTIMETAL_BPF_PATH="/path/to/bpf/objects"  # Override BPF object path (development only)
```

> **Important**: The System Agent does **not** use `ANTIMETAL_*` prefixed environment variables for configuration flags. Only the specific environment variables listed above are recognized.

## Common Configuration Scenarios

### Production Deployment (Kubernetes DaemonSet)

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
          - --intake-address=intake.antimetal.com:443
          - --kubernetes-provider=eks
          - --kubernetes-provider-eks-autodiscover=true
          - --hardware-update-interval=5m
          - --max-stream-age=10m
          - --zap-log-level=info
        env:
        - name: INTAKE_API_KEY
          valueFrom:
            secretKeyRef:
              name: antimetal-credentials
              key: api-key
        - name: NODE_NAME
          valueFrom:
            fieldRef:
              fieldPath: spec.nodeName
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
```

### Development/Testing (KIND Cluster)

```bash
# Run locally against KIND cluster
./system-agent \
  --intake-api-key="dev-api-key" \
  --intake-address="localhost:8443" \
  --intake-secure=false \
  --kubernetes-provider=kind \
  --data-directory="" \
  --zap-devel \
  --pprof-address=":6060"
```

### EKS Production with Specific Configuration

```bash
./system-agent \
  --intake-api-key="${API_KEY}" \
  --intake-address="intake.antimetal.com:443" \
  --kubernetes-provider=eks \
  --kubernetes-provider-eks-region="us-west-2" \
  --kubernetes-provider-eks-account-id="123456789012" \
  --kubernetes-provider-eks-cluster-name="prod-cluster" \
  --hardware-update-interval=10m \
  --max-stream-age=15m \
  --metrics-bind-address=":9090" \
  --health-probe-bind-address=":8081" \
  --zap-encoder=json \
  --zap-log-level=info
```

### Minimal Configuration (Testing)

```bash
# Absolute minimum configuration
./system-agent --intake-api-key="your-api-key"

# This will use all defaults:
# - intake-address: intake.antimetal.com:443
# - kubernetes-provider: kind
# - data-directory: /var/lib/antimetal
# - metrics on :8080
# - health on :8081
```

### Standalone Mode (Non-Kubernetes)

```bash
# Run on bare metal or VM without Kubernetes
./system-agent \
  --intake-api-key="your-api-key" \
  --enable-kubernetes-controller=false \
  --data-directory="/var/lib/antimetal" \
  --hardware-update-interval=5m

# Standalone mode enables:
# - Hardware manager for system metrics
# - Container manager for Docker/containerd metrics
# - Instance intake worker for streaming data
# - Resource store for local data persistence
# - Health checks and metrics endpoints

# Standalone mode disables:
# - Kubernetes controller
# - Kubernetes intake worker
# - Leader election
```

For detailed information about deployment modes, see [Deployment Modes](Deployment-Modes).

## ProfileCollectionConfig (eBPF Profiler)

The System Agent supports eBPF-based CPU profiling through ProfileCollectionConfig files. These configurations are **machine-generated by the Antimetal control plane** and use the protobuf Object format.

### Basic Configuration

```yaml
type:
  type: "antimetal.agent.v1.ProfileCollectionConfig"
name: "cpu-profiling"
version: "1"
data: "CgpjcHUtY3ljbGVzEMCEPRg8"  # base64-encoded protobuf
# Decodes to: event_name="cpu-cycles", sample_period=1000000, interval_seconds=60
```

> **Note**: ProfileCollectionConfig files are automatically generated by the control plane. The `data` field contains a base64-encoded protobuf message with the actual configuration.

### Configuration Fields (Decoded from Data)

The base64-encoded `data` field contains these protobuf fields:

| Field | Description | Default | Example |
|-------|-------------|---------|---------|
| `event_name` | Perf event to sample | None (required) | `cpu-cycles`, `cpu-clock` |
| `sample_period` | Sampling frequency | Event-dependent | `1000000` (hardware), `10000000` (software) |
| `interval_seconds` | Profile emission interval | `60` | `30`, `120` |

### Hardware vs Software Events

**Hardware Events** (bare metal only):
- `cpu-cycles`, `instructions`, `cache-misses`
- Require PMU access
- Lower overhead, higher accuracy

**Software Events** (work everywhere):
- `cpu-clock`, `task-clock`, `page-faults`
- Work in VMs and containers
- Slightly higher overhead

### Deployment Examples

#### Bare Metal Profiling

```yaml
# /etc/antimetal/configs/profile-hardware.yaml
type:
  type: "antimetal.agent.v1.ProfileCollectionConfig"
name: "profile-hardware"
version: "1"
data: "CgpjcHUtY3ljbGVzEMCEPRg8"
# Decodes to: event_name="cpu-cycles", sample_period=1000000, interval_seconds=60
```

#### VM/Container Profiling

```yaml
# /etc/antimetal/configs/profile-software.yaml
type:
  type: "antimetal.agent.v1.ProfileCollectionConfig"
name: "profile-software"
version: "1"
data: "CgljcHUtY2xvY2sQgMLXLxge"
# Decodes to: event_name="cpu-clock", sample_period=10000000, interval_seconds=30
```

### Multiple Event Profiling

Create separate config files for each event:

```bash
# Deploy multiple profilers
ls /etc/antimetal/configs/
profile-cycles.yaml
profile-instructions.yaml
profile-cache.yaml
```

### Configuration Management

- Configs are deployed by the control plane to `/etc/antimetal/configs/` or `/var/lib/antimetal/configs/`
- Supports hot-reloading (configs updated dynamically by control plane)
- Automatic validation during protobuf decoding

For complete ProfileCollectionConfig documentation, see [ProfileCollectionConfig](ProfileCollectionConfig).

## Configuration Best Practices

### 1. API Key Security

- **Never** hardcode API keys in configuration files
- Use Kubernetes secrets or environment variables
- Rotate API keys regularly

### 2. Resource Limits

- Set appropriate CPU and memory limits in Kubernetes
- The agent typically uses:
  - CPU: 100m-500m
  - Memory: 128Mi-512Mi

### 3. Provider Detection

- Use `--kubernetes-provider-eks-autodiscover=true` for EKS
- Let the agent auto-detect when possible
- Only override when necessary

### 4. Monitoring

- Keep metrics endpoint enabled for observability
- Use Prometheus to scrape metrics from `:8080/metrics`
- Monitor agent health via `:8081/healthz`

### 5. Logging

- Use JSON encoding (`--zap-encoder=json`) in production
- Set appropriate log level (`--zap-log-level=info`)
- Use development mode (`--zap-devel`) only for debugging

### 6. Stream Management

- Default `--max-stream-age=10m` is suitable for most cases
- Increase for more stable connections
- Decrease for faster recovery from network issues

## Troubleshooting

### Common Issues

#### 1. Agent Can't Connect to Intake Service

```bash
# Check connectivity
--intake-address="intake.antimetal.com:443"
--intake-secure=true

# For testing with local intake
--intake-address="localhost:8443"
--intake-secure=false
```

#### 2. Missing Performance Metrics

```bash
# Ensure host paths are mounted correctly
export HOST_PROC="/host/proc"
export HOST_SYS="/host/sys"
export HOST_DEV="/host/dev"
```

#### 3. Leader Election Conflicts

```bash
# Disable for single-agent deployments
--leader-elect=false

# Or ensure proper RBAC permissions
```

#### 4. High Memory Usage

```bash
# Use in-memory mode (no persistence)
--data-directory=""

# Reduce hardware update frequency
--hardware-update-interval=30m
```

### Debug Mode

Enable comprehensive debugging:

```bash
./system-agent \
  --intake-api-key="your-api-key" \
  --zap-devel \
  --zap-log-level=debug \
  --pprof-address=":6060"

# Then access pprof:
# go tool pprof http://localhost:6060/debug/pprof/heap
# go tool pprof http://localhost:6060/debug/pprof/profile
```

## Migration Notes

### From Previous Versions

If migrating from older documentation or configurations:

1. **Remove all YAML configuration files** - Not supported
2. **Update flag names**:
   - `--intake-endpoint` → `--intake-address`
   - `--cluster-name` → Use provider-specific flags
3. **Remove invalid environment variables**:
   - No `ANTIMETAL_*` prefix for configuration
   - Only use documented environment variables
4. **Update collector configuration**:
   - Collectors are always enabled (no `--collectors` flag)
   - Use capabilities system for automatic detection

## Related Documentation

- [Architecture Overview](Architecture-Overview) - System architecture
- [Kubernetes Deployment](Kubernetes-Deployment) - Kubernetes deployment instructions
- [API Reference](API-Reference) - API documentation
- [Performance Monitoring](Performance-Monitoring) - Collector details
