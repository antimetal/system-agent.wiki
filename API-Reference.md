# API Reference

## Overview

The Antimetal System Agent uses gRPC APIs to stream infrastructure data to the platform and receive configuration updates. This document describes the agent-side implementation of these APIs.

> **Note**: The System Agent is a data collector and streamer, not an API server. It connects to the Antimetal platform and streams data using the protocols described here.

## gRPC Services

The System Agent implements two primary gRPC services for communication with the Antimetal platform:

### 1. IntakeService - Data Streaming

The IntakeService handles streaming infrastructure graph changes to the platform using delta operations.

#### Service Definition

```protobuf
service IntakeService {
  // Stream infrastructure graph changes using delta operations
  // Client streaming: agent sends stream of DeltaRequest, receives single DeltaResponse
  rpc Delta(stream DeltaRequest) returns (DeltaResponse);
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L27-L29)

#### Message Types

##### DeltaRequest

```protobuf
message DeltaRequest {
  string client_id = 1;      // Unique identifier for the agent
  repeated Delta deltas = 2; // Batch of delta operations
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L31-L34)

##### Delta

```protobuf
message Delta {
  DeltaOperation op = 1;        // Operation type (CREATE, UPDATE, DELETE, HEARTBEAT)
  repeated Object objects = 2;  // Objects affected by this delta
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L39-L42)

##### DeltaOperation

```protobuf
enum DeltaOperation {
  DELTA_OPERATION_CREATE = 0;    // Create new object in graph
  DELTA_OPERATION_UPDATE = 1;    // Update existing object
  DELTA_OPERATION_DELETE = 2;    // Remove object from graph
  DELTA_OPERATION_HEARTBEAT = 3; // Keep object with TTL alive
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L45-L55)

##### Object

Objects use a flexible structure with TTL support:

```protobuf
message Object {
  TypeDescriptor type = 1;     // Object type information
  google.protobuf.Any object = 2; // Actual object data
  Duration ttl = 3;             // Time-to-live for the object
  string delta_version = 4;     // Version for state tracking
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/resource/v1/object.proto#L27-L54)

##### DeltaResponse

```protobuf
message DeltaResponse {
  // Empty - acknowledgment only
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/service/resource/v1/intake.proto#L36)

#### Key Concepts

**TTL (Time-to-Live)**: Objects can have a TTL, after which they're automatically removed from the graph unless kept alive by heartbeat operations. [Default: 5 minutes](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L35)

**Heartbeat Operations**: Special delta operations that refresh an object's TTL without modifying its data. [Interval: 1 minute](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L36)

**Delta Versioning**: Each object includes a `delta_version` for state tracking and consistency. [Implementation](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L46-L56)

**Batching**: Multiple deltas are batched together for efficient transmission. [Default batch size: 100](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L37)

### 2. AgentManagementService - Configuration Management

The AgentManagementService handles bidirectional streaming for agent configuration updates.

#### Service Definition

```protobuf
service AgentManagementService {
  // Bidirectional streaming for agent configuration management
  rpc WatchConfig(stream WatchConfigRequest) returns (stream WatchConfigResponse);
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/antimetal/service/agent/v1/service.proto#L313-L320)

#### Request Types

```protobuf
enum WatchConfigRequestType {
  WATCH_CONFIG_REQUEST_TYPE_INITIAL = 0;  // Initial connection with capabilities
  WATCH_CONFIG_REQUEST_TYPE_ACK = 1;      // Acknowledge successful config application
  WATCH_CONFIG_REQUEST_TYPE_NACK = 2;     // Reject config with error details
}
```

[View in GitHub](https://github.com/antimetal/apis/blob/817bb5cba5b07b4ce7e9c6b73f9fc7b9c4bd9478/api/antimetal/service/agent/v1/service.proto#L324-L340)

#### Message Flow

1. **Initial Request**: Agent sends capabilities and current configuration
2. **Config Response**: Server sends configuration updates
3. **ACK/NACK**: Agent acknowledges or rejects configuration
4. **Continuous Updates**: Stream remains open for real-time updates

## Authentication

The System Agent authenticates using bearer tokens in gRPC metadata:

```go
// Authentication header format
metadata.Pairs("authorization", fmt.Sprintf("bearer %s", apiKey))
```

[View implementation](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/internal/intake/worker.go#L287)

## Connection Management

### gRPC Connection Setup

```go
import (
    "google.golang.org/grpc"
    "google.golang.org/grpc/credentials"
    "google.golang.org/grpc/metadata"
)

// Create secure connection
conn, err := grpc.Dial(
    intakeAddress,
    grpc.WithTransportCredentials(credentials.NewTLS(&tls.Config{})),
)

// Create client
client := intakev1.NewIntakeServiceClient(conn)
```

### Streaming Pattern

```go
// Create streaming context with authentication
ctx := metadata.NewOutgoingContext(
    context.Background(),
    metadata.Pairs("authorization", fmt.Sprintf("bearer %s", apiKey)),
)

// Open stream
stream, err := client.Delta(ctx)

// Send delta batches
for _, batch := range batches {
    err := stream.Send(&intakev1.DeltaRequest{
        ClientId: clientID,
        Deltas:   batch,
    })
}

// Close stream and receive response
response, err := stream.CloseAndRecv()
```

## Data Types

The System Agent streams various infrastructure data types:

### Hardware Metrics

- CPU information and statistics
- Memory utilization
- Disk I/O and capacity
- Network interface statistics
- NUMA topology

### Kubernetes Resources

- Pods, Services, Deployments
- ConfigMaps, Secrets
- Nodes, Namespaces
- Custom Resources

### Runtime Information

- Process statistics
- Container metrics
- eBPF events (execsnoop)
- System load and kernel messages

## Error Handling

### Retry Logic

The agent implements exponential backoff for connection failures:

```go
backoff := backoff.NewExponentialBackOff()
backoff.MaxElapsedTime = 5 * time.Minute
```

### Stream Management

- Streams are recreated after `maxStreamAge` (default: 10 minutes)
- Automatic reconnection on stream failures
- Graceful shutdown with context cancellation

## Performance Considerations

### Batching

- Default batch size: 100 deltas
- Flush period: 1 second
- Automatic flush on batch size or timeout

### Rate Limiting

- Workqueue with rate limiting for batch processing
- Prevents overwhelming the platform with data

### Resource Efficiency

- Heartbeat interval: 1 minute (reduces unnecessary updates)
- Delta compression through batching
- Efficient protobuf encoding

## Integration Example

Complete example of agent integration:

```go
package main

import (
    "context"
    "time"
    
    intakev1 "github.com/antimetal/agent/pkg/api/service/resource/v1"
    resourcev1 "github.com/antimetal/agent/pkg/api/resource/v1"
)

func streamDeltas(client intakev1.IntakeServiceClient, apiKey string) error {
    // Create context with auth
    ctx := metadata.NewOutgoingContext(
        context.Background(),
        metadata.Pairs("authorization", fmt.Sprintf("bearer %s", apiKey)),
    )
    
    // Open stream
    stream, err := client.Delta(ctx)
    if err != nil {
        return err
    }
    
    // Create delta batch
    delta := &intakev1.Delta{
        Op: intakev1.DeltaOperation_DELTA_OPERATION_CREATE,
        Objects: []*resourcev1.Object{
            // Your objects here
        },
    }
    
    // Send request
    err = stream.Send(&intakev1.DeltaRequest{
        ClientId: "agent-123",
        Deltas:   []*intakev1.Delta{delta},
    })
    
    // Close and receive response
    _, err = stream.CloseAndRecv()
    return err
}
```

## Protocol Buffer Definitions

The generated Go code from protobuf definitions can be found at:

- [IntakeService](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/service/resource/v1/intake.pb.go) - Data streaming service
- [AgentManagementService](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/service/agent/v1/service.pb.go) - Configuration management
- [Object & TypeDescriptor](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/resource/v1/object.pb.go) - Core data types
- [Agent Config Types](https://github.com/antimetal/system-agent/tree/main/pkg/api/antimetal/agent/v1) - Configuration structures
- [Hardware Types](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/hardware/v1/hardware.pb.go) - Hardware metrics
- [Runtime Types](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/api/antimetal/runtime/v1/linux.pb.go) - Linux runtime info

## Related Documentation

- [Architecture Overview](Architecture-Overview) - System architecture and components
- [Performance Monitoring](Performance-Monitoring) - Collector implementations
- [Configuration Guide](Configuration-Guide) - Agent configuration options
