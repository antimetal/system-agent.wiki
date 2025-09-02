# gRPC API

## Overview

The Antimetal System Agent uses gRPC for high-performance, bidirectional streaming communication with the Antimetal platform. This document provides detailed information about the gRPC protocols, message formats, and integration patterns.

## Architecture

The agent acts as a gRPC **client** that:

- Streams infrastructure data to the platform via `IntakeService`
- Receives configuration updates via `AgentManagementService`
- Maintains persistent connections with automatic reconnection
- Implements efficient batching and compression

## IntakeService - Data Streaming

### Service Definition

```protobuf
service IntakeService {
  // Client streaming RPC for sending infrastructure graph deltas
  rpc Delta(stream DeltaRequest) returns (DeltaResponse);
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L27-L29)

### Core Concepts

#### Delta Operations

The agent streams changes to the infrastructure graph using delta operations:

- **CREATE**: Add new objects to the graph
- **UPDATE**: Modify existing objects
- **DELETE**: Remove objects from the graph
- **HEARTBEAT**: Keep objects with TTL alive

#### Object Model

Objects in the graph use a flexible structure:

```protobuf
message Object {
  TypeDescriptor type = 1;        // Type information
  google.protobuf.Any object = 2; // Actual data (polymorphic)
  Duration ttl = 3;                // Time-to-live
  string delta_version = 4;        // Version tracking
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/resource/v1/object.proto#L27-L54)

#### TTL Management

Objects can have a Time-To-Live (TTL) which enables:

- Automatic cleanup of stale data
- Reduced network traffic (heartbeats instead of full updates)
- Graceful handling of agent disconnections

[Default TTL: 5 minutes](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L35)  
[Heartbeat interval: 1 minute](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L36)

### Message Formats

#### DeltaRequest

```protobuf
message DeltaRequest {
  string client_id = 1;      // Unique agent identifier
  repeated Delta deltas = 2; // Batch of operations
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L31-L34)

#### Delta

```protobuf
message Delta {
  DeltaOperation op = 1;       // Operation type
  repeated Object objects = 2; // Affected objects
}

enum DeltaOperation {
  DELTA_OPERATION_CREATE = 0;
  DELTA_OPERATION_UPDATE = 1;
  DELTA_OPERATION_DELETE = 2;
  DELTA_OPERATION_HEARTBEAT = 3;
}
```

[View Delta source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L39-L42)  
[View DeltaOperation source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L45-L55)

#### DeltaResponse

```protobuf
message DeltaResponse {
  // Empty - serves as acknowledgment
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L36)

### Streaming Flow

```mermaid
sequenceDiagram
    participant Agent
    participant Platform
    
    Agent->>Platform: Connect with TLS
    Agent->>Platform: Send auth metadata
    Agent->>Platform: Open Delta stream
    
    loop Continuous Streaming
        Agent->>Agent: Batch deltas
        Agent->>Platform: Send DeltaRequest
        Note over Platform: Process deltas
    end
    
    Agent->>Platform: Close stream
    Platform-->>Agent: DeltaResponse (ACK)
```

### Implementation Example

```go
func (w *worker) streamDeltas(ctx context.Context) error {
    // Add authentication to context
    authCtx := metadata.NewOutgoingContext(
        ctx,
        metadata.Pairs("authorization", fmt.Sprintf("bearer %s", w.apiKey)),
    )
    
    // Open stream
    stream, err := w.client.Delta(authCtx)
    if err != nil {
        return fmt.Errorf("failed to open stream: %w", err)
    }
    
    // Send batched deltas
    for batch := range w.queue {
        req := &intakev1.DeltaRequest{
            ClientId: w.clientID,
            Deltas:   batch.deltas,
        }
        
        if err := stream.Send(req); err != nil {
            return fmt.Errorf("failed to send batch: %w", err)
        }
    }
    
    // Close and receive acknowledgment
    _, err = stream.CloseAndRecv()
    return err
}
```

## AgentManagementService - Configuration Management

### Service Definition

```protobuf
service AgentManagementService {
  // Bidirectional streaming for configuration updates
  rpc WatchConfig(stream WatchConfigRequest) returns (stream WatchConfigResponse);
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/antimetal/service/agent/v1/service.proto#L313-L320)

### Request Types

```protobuf
enum WatchConfigRequestType {
  WATCH_CONFIG_REQUEST_TYPE_INITIAL = 0;  // Initial connection
  WATCH_CONFIG_REQUEST_TYPE_ACK = 1;      // Acknowledge config
  WATCH_CONFIG_REQUEST_TYPE_NACK = 2;     // Reject config
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/antimetal/service/agent/v1/service.proto#L324-L340)

### Configuration Flow

```mermaid
sequenceDiagram
    participant Agent
    participant Platform
    
    Agent->>Platform: INITIAL request (capabilities)
    Platform-->>Agent: Configuration response
    
    alt Config Valid
        Agent->>Platform: ACK (sequence number)
        Agent->>Agent: Apply configuration
    else Config Invalid
        Agent->>Platform: NACK (error details)
        Platform-->>Agent: Alternative config
    end
    
    loop Real-time Updates
        Platform-->>Agent: Config updates
        Agent->>Platform: ACK/NACK
    end
```

### Message Structures

#### WatchConfigRequest

```protobuf
message WatchConfigRequest {
  WatchConfigRequestType type = 1;
  
  // For INITIAL requests
  AgentInstance instance = 2;           // Agent information
  repeated string capabilities = 3;     // Supported collectors
  
  // For ACK/NACK requests
  uint64 sequence = 4;                  // Response sequence
  google.rpc.Status error = 5;          // Error for NACK
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/antimetal/service/agent/v1/service.proto#L345-L372)

#### WatchConfigResponse

```protobuf
message WatchConfigResponse {
  uint64 sequence = 1;                  // For correlation
  AgentConfig config = 2;               // Configuration data
}
```

[View source](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/antimetal/service/agent/v1/service.proto#L376-L386)

## Authentication

### Bearer Token Authentication

```go
// Create metadata with bearer token
md := metadata.Pairs("authorization", fmt.Sprintf("bearer %s", apiKey))

// Add to outgoing context
ctx := metadata.NewOutgoingContext(context.Background(), md)
```

[View implementation](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L287)

### TLS Configuration

```go
// Create TLS credentials
creds := credentials.NewTLS(&tls.Config{
    ServerName: "api.antimetal.com",
})

// Dial with credentials
conn, err := grpc.Dial(
    address,
    grpc.WithTransportCredentials(creds),
)
```

## Connection Management

### Connection Options

```go
// Recommended connection options
opts := []grpc.DialOption{
    grpc.WithTransportCredentials(creds),
    grpc.WithKeepaliveParams(keepalive.ClientParameters{
        Time:                10 * time.Second,
        Timeout:             5 * time.Second,
        PermitWithoutStream: true,
    }),
    grpc.WithDefaultCallOptions(
        grpc.MaxCallRecvMsgSize(10 * 1024 * 1024), // 10MB
        grpc.MaxCallSendMsgSize(10 * 1024 * 1024), // 10MB
    ),
}
```

### Retry and Backoff

```go
// Exponential backoff configuration
backoffConfig := backoff.Config{
    BaseDelay:  1.0 * time.Second,
    Multiplier: 1.6,
    Jitter:     0.2,
    MaxDelay:   120 * time.Second,
}
```

### Stream Lifecycle Management

```go
const maxStreamAge = 10 * time.Minute  // [View source](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L141)

// Recreate streams periodically
ticker := time.NewTicker(maxStreamAge)
defer ticker.Stop()

for {
    select {
    case <-ticker.C:
        // Close old stream
        stream.CloseSend()
        // Create new stream
        stream = createNewStream()
    }
}
```

## Performance Optimization

### Batching Strategy

```go
const (
    maxBatchSize = 100              // Maximum deltas per batch
    flushPeriod  = 1 * time.Second  // Maximum time before flush
)
```

[View constants](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L37-L38)

```go

// Batch deltas for efficiency
batch := make([]*Delta, 0, maxBatchSize)
timer := time.NewTimer(flushPeriod)

for {
    select {
    case delta := <-deltaChan:
        batch = append(batch, delta)
        if len(batch) >= maxBatchSize {
            sendBatch(batch)
            batch = batch[:0]
            timer.Reset(flushPeriod)
        }
    case <-timer.C:
        if len(batch) > 0 {
            sendBatch(batch)
            batch = batch[:0]
        }
        timer.Reset(flushPeriod)
    }
}
```

### Compression

gRPC automatically applies gzip compression when beneficial:

```go
// Enable compression
import _ "google.golang.org/grpc/encoding/gzip"

// Use in calls
grpc.UseCompressor(gzip.Name)
```

## Error Handling

### Error Categories

| Error Type | Handling Strategy |
|------------|-------------------|
| Network failures | Exponential backoff retry |
| Authentication errors | Refresh token and retry |
| Invalid data | Log and skip item |
| Rate limiting | Slow down with backoff |
| Stream age exceeded | Recreate stream |

### Error Recovery Example

```go
func (w *worker) handleStreamError(err error) {
    status, ok := status.FromError(err)
    if !ok {
        // Non-gRPC error
        w.logger.Error(err, "stream error")
        return
    }
    
    switch status.Code() {
    case codes.Unavailable:
        // Network issue - retry with backoff
        w.reconnectWithBackoff()
    case codes.Unauthenticated:
        // Auth failure - refresh token
        w.refreshAuthentication()
    case codes.ResourceExhausted:
        // Rate limit - slow down
        w.increaseDelay()
    default:
        w.logger.Error(err, "unexpected error", "code", status.Code())
    }
}
```

## Monitoring and Observability

### Metrics

Key metrics to monitor:

- Stream duration and age
- Batch size and frequency
- Delta operation counts by type
- Error rates by category
- Latency percentiles

### Logging

```go
// Structured logging for debugging
logger.Info("stream metrics",
    "stream_id", streamID,
    "duration", time.Since(startTime),
    "deltas_sent", deltaCount,
    "batches_sent", batchCount,
    "errors", errorCount,
)
```

## Protocol Buffer Schema

### Generated Go Code

The protobuf-generated Go code is located at:

- [IntakeService](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/service/resource/v1/intake.pb.go) - Intake service and messages
- [AgentManagementService](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/service/agent/v1/service.pb.go) - Config management service
- [Object Types](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/resource/v1/object.pb.go) - Core object definitions
- [Agent Config](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/agent/v1/config.pb.go) - Configuration structures
- [Agent Instance](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/agent/v1/instance.pb.go) - Agent instance data
- [Hardware Types](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/hardware/v1/hardware.pb.go) - Hardware metrics
- [Linux Runtime](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/runtime/v1/linux.pb.go) - Linux-specific types

### Protobuf Generation

The Go code is generated from `.proto` files using:

```bash
protoc --go_out=. --go-grpc_out=. \
    --go_opt=paths=source_relative \
    --go-grpc_opt=paths=source_relative \
    *.proto
```

Note: The actual `.proto` source files are not included in the public repository.

## Security Considerations

### TLS Requirements

- Minimum TLS version: 1.2
- Strong cipher suites only
- Certificate validation required
- Server name verification

### Token Management

- Tokens should be stored securely
- Implement token rotation
- Never log tokens
- Use short-lived tokens when possible

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Connection refused | Wrong address/port | Verify intake address configuration |
| Authentication failed | Invalid/expired token | Check API key validity |
| Stream closes immediately | Protocol mismatch | Verify protobuf versions |
| High memory usage | Large batch sizes | Reduce maxBatchSize |
| Missing data | TTL expiration | Decrease heartbeat interval |

### Debug Logging

Enable verbose gRPC logging:

```go
import "google.golang.org/grpc/grpclog"

// Enable debug logging
grpclog.SetLoggerV2(grpclog.NewLoggerV2(
    os.Stdout, os.Stdout, os.Stderr,
))
```

## Related Documentation

- [API Reference](API-Reference) - Complete API documentation
- [Architecture Overview](Architecture-Overview) - System architecture
- [Performance Monitoring](Performance-Monitoring) - Collector details
- [Configuration Guide](Configuration-Guide) - Agent configuration
