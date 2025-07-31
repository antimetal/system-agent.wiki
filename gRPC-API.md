# gRPC API Reference

The Antimetal System Agent communicates with the intake service using gRPC streaming. This page documents the protocol, messages, and integration patterns.

## Protocol Overview

- **Transport**: gRPC over HTTP/2
- **Encoding**: Protocol Buffers (proto3)
- **Pattern**: Bidirectional streaming
- **Security**: TLS with API key authentication

## Service Definition

```protobuf
service IntakeService {
  // Bidirectional streaming for resource updates
  rpc StreamDeltas(stream DeltaBatch) returns (stream DeltaResponse);
  
  // Health check endpoint
  rpc HealthCheck(HealthRequest) returns (HealthResponse);
}
```

## Core Messages

### DeltaBatch

The primary message for sending resource updates:

```protobuf
message DeltaBatch {
  // Unique batch identifier
  string batch_id = 1;
  
  // Timestamp when batch was created
  google.protobuf.Timestamp timestamp = 2;
  
  // Agent metadata
  AgentInfo agent_info = 3;
  
  // Resource deltas in this batch
  repeated Delta deltas = 4;
  
  // Batch sequence number for ordering
  uint64 sequence = 5;
}

message AgentInfo {
  // Agent version
  string version = 1;
  
  // Cluster information
  string cluster_name = 2;
  string cloud_provider = 3;
  string region = 4;
  
  // Node information
  string node_name = 5;
}

message Delta {
  // Operation type
  enum Operation {
    ADD = 0;
    UPDATE = 1;
    DELETE = 2;
  }
  
  Operation operation = 1;
  
  // Resource that changed
  Resource resource = 2;
  
  // Previous resource state (for updates)
  Resource previous = 3;
  
  // Change timestamp
  google.protobuf.Timestamp timestamp = 4;
}
```

### Resource

Generic resource representation:

```protobuf
message Resource {
  // Resource identifier
  ResourceRef ref = 1;
  
  // Resource data (varies by type)
  google.protobuf.Any data = 2;
  
  // Resource metadata
  map<string, string> labels = 3;
  map<string, string> annotations = 4;
  
  // Timestamps
  google.protobuf.Timestamp created_at = 5;
  google.protobuf.Timestamp updated_at = 6;
  
  // Relationships to other resources
  repeated Relationship relationships = 7;
}

message ResourceRef {
  // Kubernetes-style reference
  string group = 1;
  string version = 2;
  string kind = 3;
  string namespace = 4;
  string name = 5;
  
  // Unique identifier
  string uid = 6;
}

message Relationship {
  // RDF-style triplet
  ResourceRef subject = 1;
  string predicate = 2;
  ResourceRef object = 3;
}
```

### DeltaResponse

Server acknowledgment:

```protobuf
message DeltaResponse {
  // Batch ID being acknowledged
  string batch_id = 1;
  
  // Processing status
  enum Status {
    SUCCESS = 0;
    PARTIAL_SUCCESS = 1;
    FAILURE = 2;
  }
  
  Status status = 2;
  
  // Error details if any
  string error_message = 3;
  
  // Successfully processed delta count
  int32 processed_count = 4;
  
  // Server timestamp
  google.protobuf.Timestamp timestamp = 5;
}
```

## Resource Types

### Kubernetes Resources

Common Kubernetes resources collected:

```protobuf
// Node information
message NodeInfo {
  string provider_id = 1;
  string kernel_version = 2;
  string os_image = 3;
  string container_runtime = 4;
  string kubelet_version = 5;
  
  // Capacity and allocatable
  map<string, string> capacity = 6;
  map<string, string> allocatable = 7;
  
  // Conditions
  repeated NodeCondition conditions = 8;
  
  // Addresses
  repeated NodeAddress addresses = 9;
}

// Pod information
message PodInfo {
  string node_name = 1;
  string phase = 2;
  string qos_class = 3;
  
  // Container statuses
  repeated ContainerStatus containers = 4;
  
  // Resource requests/limits
  map<string, string> requests = 5;
  map<string, string> limits = 6;
}
```

### Performance Metrics

```protobuf
message PerformanceMetrics {
  // Metric type
  string type = 1;
  
  // Collection timestamp
  google.protobuf.Timestamp timestamp = 2;
  
  // Node/container association
  string node_name = 3;
  string container_id = 4;
  
  // Metric data (type-specific)
  google.protobuf.Any data = 5;
}

// Example: CPU metrics
message CPUMetrics {
  double usage_percent = 1;
  uint64 user_time = 2;
  uint64 system_time = 3;
  uint64 idle_time = 4;
  uint32 core_count = 5;
}
```

## Connection Management

### Authentication

```go
// Client setup with API key
creds := credentials.NewTLS(&tls.Config{})
opts := []grpc.DialOption{
    grpc.WithTransportCredentials(creds),
    grpc.WithPerRPCCredentials(&apiKeyAuth{
        apiKey: "YOUR_API_KEY",
    }),
}

conn, err := grpc.Dial("intake.antimetal.com:443", opts...)
```

### Stream Lifecycle

```go
// 1. Create client and stream
client := intake.NewIntakeServiceClient(conn)
stream, err := client.StreamDeltas(ctx)

// 2. Send agent info on connect
err = stream.Send(&DeltaBatch{
    BatchId:   uuid.New().String(),
    Timestamp: timestamppb.Now(),
    AgentInfo: &AgentInfo{
        Version:      version,
        ClusterName:  clusterName,
        CloudProvider: provider,
        Region:       region,
        NodeName:     nodeName,
    },
})

// 3. Stream deltas
for batch := range batchChannel {
    err = stream.Send(batch)
    if err != nil {
        // Handle reconnection
    }
}

// 4. Receive acknowledgments
for {
    resp, err := stream.Recv()
    if err != nil {
        // Handle errors
    }
    // Process response
}
```

### Error Handling

```go
// Exponential backoff for reconnection
backoff := backoff.NewExponentialBackOff()
backoff.MaxElapsedTime = 0 // Infinite retries

operation := func() error {
    stream, err = client.StreamDeltas(ctx)
    if err != nil {
        return err
    }
    return streamLoop(stream)
}

err = backoff.Retry(operation, backoff)
```

## Batching Strategy

### Batch Configuration

```go
type BatchConfig struct {
    MaxSize       int           // Max deltas per batch
    MaxWait       time.Duration // Max time before sending
    MaxBytes      int           // Max batch size in bytes
}

// Default configuration
config := BatchConfig{
    MaxSize:  100,
    MaxWait:  10 * time.Second,
    MaxBytes: 1 * 1024 * 1024, // 1MB
}
```

### Batching Logic

```go
func (b *Batcher) Run(ctx context.Context) {
    ticker := time.NewTicker(b.config.MaxWait)
    defer ticker.Stop()
    
    var batch []*Delta
    
    for {
        select {
        case delta := <-b.input:
            batch = append(batch, delta)
            
            if b.shouldSend(batch) {
                b.send(batch)
                batch = nil
            }
            
        case <-ticker.C:
            if len(batch) > 0 {
                b.send(batch)
                batch = nil
            }
            
        case <-ctx.Done():
            return
        }
    }
}
```

## Best Practices

### 1. Connection Management

- Use exponential backoff for reconnections
- Implement heartbeat/keepalive
- Handle stream termination gracefully
- Monitor connection health metrics

### 2. Batching

- Balance between latency and throughput
- Consider message size limits (4MB default)
- Group related changes in same batch
- Maintain order for dependent resources

### 3. Error Handling

- Implement circuit breakers
- Queue messages during outages
- Log failed batches for debugging
- Monitor acknowledgment rates

### 4. Performance

- Use connection pooling for multiple streams
- Compress large payloads
- Implement client-side rate limiting
- Monitor memory usage of queues

## Integration Examples

### Basic Client

```go
package main

import (
    "context"
    "log"
    
    "google.golang.org/grpc"
    "github.com/antimetal/system-agent/api/intake"
)

func main() {
    // Connect to intake service
    conn, err := grpc.Dial("intake.antimetal.com:443",
        grpc.WithTransportCredentials(credentials.NewTLS(&tls.Config{})),
    )
    if err != nil {
        log.Fatal(err)
    }
    defer conn.Close()
    
    // Create client
    client := intake.NewIntakeServiceClient(conn)
    
    // Start streaming
    stream, err := client.StreamDeltas(context.Background())
    if err != nil {
        log.Fatal(err)
    }
    
    // Send updates
    // ... your integration logic ...
}
```

### Custom Resource Integration

```go
// Define your resource type
type CustomResource struct {
    Name   string
    Status string
    Metrics map[string]float64
}

// Convert to Resource message
func (c *CustomResource) ToResource() *Resource {
    data, _ := anypb.New(&CustomResourceProto{
        Name:    c.Name,
        Status:  c.Status,
        Metrics: c.Metrics,
    })
    
    return &Resource{
        Ref: &ResourceRef{
            Group:   "custom.io",
            Version: "v1",
            Kind:    "CustomResource",
            Name:    c.Name,
        },
        Data: data,
        UpdatedAt: timestamppb.Now(),
    }
}
```

## Monitoring Integration

### Metrics to Track

```go
var (
    batchesSent = prometheus.NewCounterVec(
        prometheus.CounterOpts{
            Name: "intake_batches_sent_total",
            Help: "Total number of batches sent",
        },
        []string{"status"},
    )
    
    deltasQueued = prometheus.NewGauge(
        prometheus.GaugeOpts{
            Name: "intake_deltas_queued",
            Help: "Number of deltas waiting to be sent",
        },
    )
    
    streamDuration = prometheus.NewHistogram(
        prometheus.HistogramOpts{
            Name: "intake_stream_duration_seconds",
            Help: "Duration of stream connections",
        },
    )
)
```

### Health Checks

```go
func (c *IntakeClient) IsHealthy() bool {
    ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
    defer cancel()
    
    resp, err := c.client.HealthCheck(ctx, &HealthRequest{})
    if err != nil {
        return false
    }
    
    return resp.Status == HealthResponse_HEALTHY
}
```

## Protobuf Files

The complete protobuf definitions are available in:

- [`api/intake/v1/intake.proto`](https://github.com/antimetal/system-agent/blob/main/api/intake/v1/intake.proto)
- [`api/common/v1/resource.proto`](https://github.com/antimetal/system-agent/blob/main/api/common/v1/resource.proto)

## Next Steps

- [Resource Types](Resource-Types) - Detailed resource schemas
- [Performance Metrics](Performance-Metrics) - Available metric types
- [Integration Guide](Integration-Guide) - Step-by-step integration

---

*Need help? Contact support@antimetal.com*
