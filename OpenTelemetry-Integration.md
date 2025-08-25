# OpenTelemetry Integration Guide

## Quick Start

The system-agent exports metrics to OpenTelemetry Collector via OTLP gRPC protocol. This guide covers setup, configuration, and common integration patterns.

## Basic Setup

### 1. Enable OpenTelemetry Export

```bash
./system-agent \
  --enable-metrics \
  --enable-otel \
  --otel-endpoint localhost:4317
```

### 2. OpenTelemetry Collector Configuration

Create `collector.yaml`:

```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317

processors:
  batch:
    timeout: 1s
    send_batch_size: 1024

exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
    namespace: "antimetal"

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [prometheus]
```

### 3. Run Collector

```bash
docker run -v $(pwd)/collector.yaml:/etc/collector.yaml \
  -p 4317:4317 -p 8889:8889 \
  otel/opentelemetry-collector-contrib:latest \
  --config=/etc/collector.yaml
```

## Configuration Options

### Command Line Flags

| Flag | Default | Description |
|------|---------|-------------|
| `--enable-otel` | `false` | Enable OpenTelemetry consumer |
| `--otel-endpoint` | `localhost:4317` | OTLP gRPC endpoint |
| `--otel-insecure` | `false` | Disable TLS (for development) |
| `--otel-compression` | `gzip` | Compression: `gzip` or `none` |
| `--otel-timeout` | `30s` | Export timeout |
| `--otel-service-name` | `antimetal-agent` | Service name |
| `--otel-service-version` | `""` | Service version |

### Environment Variables

Standard OTLP environment variables are supported:

```bash
export OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=http://collector:4317
export OTEL_SERVICE_NAME=antimetal-agent
export OTEL_SERVICE_VERSION=v1.0.0
export ENABLE_OTEL=true
```

## Exported Metrics

### System Performance Metrics

The agent exports comprehensive system metrics following OpenTelemetry semantic conventions:

#### CPU Metrics
- `system.cpu.utilization` - CPU usage percentage per core and state
  - Labels: `cpu`, `state` (user, system, idle, iowait, etc.)

#### Memory Metrics  
- `system.memory.usage` - Memory usage in bytes
  - Labels: `state` (used, free, available, cached, etc.)
- `system.memory.utilization` - Memory usage percentage

#### Disk Metrics
- `system.disk.io` - Disk I/O operations and bytes
  - Labels: `device`, `direction` (read, write)
- `system.disk.time` - Disk operation time
- `system.disk.utilization` - Disk utilization percentage

#### Network Metrics
- `system.network.io` - Network I/O packets and bytes
  - Labels: `interface`, `direction` (receive, transmit)
- `system.network.errors` - Network error counts
- `system.network.dropped` - Dropped packet counts

#### Process Metrics
- `system.processes.count` - Total process count
- `system.processes.created` - Process creation rate

#### Load Metrics
- `system.cpu.load_average` - System load average
  - Labels: `period` (1m, 5m, 15m)

### Resource Attributes

All metrics include standard resource attributes:

```yaml
resource:
  service.name: "antimetal-agent"
  service.version: "v1.0.0"
  service.instance.id: "antimetal-agent"
```

## Integration Patterns

### Prometheus Integration

Export to Prometheus via OpenTelemetry Collector:

```yaml
exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
    namespace: "antimetal"
    resource_to_telemetry_conversion:
      enabled: true
```

Prometheus scrape configuration:
```yaml
scrape_configs:
  - job_name: 'antimetal-agent'
    static_configs:
      - targets: ['collector:8889']
```

### Grafana Integration

Direct OTLP export to Grafana:

```bash
--otel-endpoint grafana-agent:4317
```

Or via Grafana Alloy:
```yaml
otelcol.receiver.otlp "antimetal" {
  grpc {
    endpoint = "0.0.0.0:4317"
  }
  
  output {
    metrics = [otelcol.exporter.prometheus.default.input]
  }
}
```

### Datadog Integration

Export to Datadog via OpenTelemetry Collector:

```yaml
exporters:
  datadog:
    api:
      key: ${DD_API_KEY}
      site: datadoghq.com
    
    # Map OpenTelemetry metrics to Datadog
    hostname: ${DD_HOST}
    tags:
      - "env:production"
      - "service:antimetal-agent"

processors:
  resource:
    attributes:
      - key: host.name
        from_attribute: service.instance.id
        action: insert

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [resource, batch]
      exporters: [datadog]
```

### Multi-Backend Export

Send metrics to multiple backends:

```yaml
exporters:
  prometheus:
    endpoint: "0.0.0.0:8889"
  
  datadog:
    api:
      key: ${DD_API_KEY}
  
  jaeger:
    endpoint: "jaeger:14250"

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [batch]
      exporters: [prometheus, datadog, jaeger]
```

## Production Deployment

### Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: antimetal-agent
spec:
  selector:
    matchLabels:
      app: antimetal-agent
  template:
    metadata:
      labels:
        app: antimetal-agent
    spec:
      containers:
      - name: agent
        image: antimetal/system-agent:latest
        args:
          - --enable-metrics
          - --enable-otel
          - --otel-endpoint=otel-collector:4317
          - --otel-service-name=antimetal-agent
        env:
        - name: NODE_NAME
          valueFrom:
            fieldRef:
              fieldPath: spec.nodeName
        - name: OTEL_SERVICE_VERSION
          value: "v1.0.0"
```

### TLS Configuration

For production, enable TLS:

```bash
# Remove --otel-insecure flag
./system-agent \
  --enable-metrics \
  --enable-otel \
  --otel-endpoint https://collector.company.com:4317
```

Collector TLS configuration:
```yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
        tls:
          cert_file: /etc/ssl/cert.pem
          key_file: /etc/ssl/key.pem
```

### Authentication

Add authentication headers:

```yaml
processors:
  headers:
    headers:
      authorization: "Bearer ${API_TOKEN}"

service:
  pipelines:
    metrics:
      receivers: [otlp]
      processors: [headers, batch]
      exporters: [prometheus]
```

## Monitoring and Observability

### Health Checks

The agent exposes health information:

```bash
curl http://localhost:8081/healthz
```

Response includes consumer health:
```json
{
  "status": "healthy",
  "consumers": {
    "opentelemetry": {
      "healthy": true,
      "events_processed": 1250,
      "errors": 0
    }
  }
}
```

### Metrics Collection Rate

Configure collection intervals:

```bash
--metrics-publish-interval 30s  # Default: 30s
```

### Debug Logging

Enable debug logging for troubleshooting:

```bash
--zap-log-level debug --enable-otel
```

Sample debug output:
```
INFO    otel-consumer   Starting OpenTelemetry consumer
DEBUG   otel-consumer   Processing metrics event    {"metric_type": "cpu"}
DEBUG   otel-consumer   Transformed to OTel format  {"instruments": 4}
```

## Troubleshooting

### Connection Issues

**Problem**: Cannot connect to collector

```bash
# Test connectivity
curl -v http://localhost:4317

# Check TLS settings
--otel-insecure  # For HTTP endpoints
```

**Problem**: Certificate errors

```bash
# Verify collector certificate
openssl s_client -connect collector:4317 -servername collector
```

### Performance Issues

**Problem**: High memory usage

```bash
# Reduce buffer size
export METRICS_BUS_BUFFER_SIZE=100

# Increase publish interval  
--metrics-publish-interval 60s
```

**Problem**: Export timeouts

```bash
# Increase timeout
--otel-timeout 60s

# Check collector performance
curl http://collector:8888/metrics
```

### Data Issues

**Problem**: Missing metrics

```bash
# Enable debug logging
--zap-log-level debug

# Check consumer status
curl http://localhost:8081/healthz
```

**Problem**: Incorrect labels

Check semantic conventions mapping in transformer logic.

## Best Practices

### Resource Management
- Set appropriate buffer sizes for your workload
- Monitor consumer health via `/healthz` endpoint
- Use compression to reduce network usage

### Security
- Always use TLS in production
- Implement proper authentication/authorization
- Regularly rotate certificates and tokens

### Observability
- Monitor the metrics pipeline itself
- Set up alerts for consumer failures
- Track export success rates

## Extensible Architecture

The OpenTelemetry integration is part of a broader extensible metrics pipeline. While OpenTelemetry provides standardized export capabilities, the architecture supports multiple concurrent consumers:

### Current Implementation
- **OpenTelemetry Consumer**: OTLP gRPC export with semantic conventions

### Future Extensions
- **Prometheus Consumer**: Direct remote write without OpenTelemetry Collector overhead  
- **Custom HTTP Consumer**: Integration with proprietary monitoring systems
- **Message Queue Consumer**: Export to Kafka, RabbitMQ, or other message brokers

The event-driven pipeline allows multiple consumers to operate simultaneously, enabling hybrid observability strategies where different metrics can be exported to different backends based on organizational needs.

## Related Documentation

- [Metrics Pipeline Architecture](Metrics-Pipeline-Architecture.md)
- [Configuration Guide](Configuration-Guide.md)
- [Performance Collectors](Performance-Collectors.md)
- [Troubleshooting](Troubleshooting.md)