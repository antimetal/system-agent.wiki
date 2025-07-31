# API Reference

> **⚠️ Work in Progress**: This documentation is currently being developed and may be incomplete or subject to change.

## Overview

This document provides a complete reference for the Antimetal System Agent APIs, including the gRPC intake protocol, REST API endpoints, and client libraries.

## gRPC Intake API

The System Agent communicates with the Antimetal platform using gRPC with Protocol Buffers.

### Service Definition

```protobuf
service IntakeService {
  // Stream Kubernetes resources
  rpc StreamResources(stream ResourceBatch) returns (stream ResourceResponse);
  
  // Send performance metrics
  rpc SendMetrics(MetricsBatch) returns (MetricsResponse);
  
  // Agent health check
  rpc HealthCheck(HealthRequest) returns (HealthResponse);
}
```

### Message Types

#### ResourceBatch

```protobuf
message ResourceBatch {
  string cluster_name = 1;
  string agent_version = 2;
  google.protobuf.Timestamp timestamp = 3;
  repeated Resource resources = 4;
}

message Resource {
  string api_version = 1;
  string kind = 2;
  ObjectMeta metadata = 3;
  google.protobuf.Any spec = 4;
  google.protobuf.Any status = 5;
}
```

#### MetricsBatch

```protobuf
message MetricsBatch {
  string cluster_name = 1;
  string node_name = 2;
  google.protobuf.Timestamp timestamp = 3;
  repeated Metric metrics = 4;
}

message Metric {
  string type = 1;
  google.protobuf.Any data = 2;
}
```

### Connection Management

```go
// Example connection setup
conn, err := grpc.Dial(
    "grpc.antimetal.com:443",
    grpc.WithTransportCredentials(credentials.NewTLS(&tls.Config{})),
    grpc.WithPerRPCCredentials(tokenAuth{token: apiKey}),
)

client := pb.NewIntakeServiceClient(conn)
```

## REST API

The Antimetal platform provides REST APIs for querying collected data.

### Authentication

All API requests require authentication:

```bash
curl -H "Authorization: Bearer YOUR_API_KEY" \
  https://api.antimetal.com/v1/clusters
```

### Base URL

```
https://api.antimetal.com/v1
```

### Endpoints

#### List Clusters

```http
GET /clusters
```

Response:

```json
{
  "clusters": [
    {
      "name": "production-eks",
      "provider": "aws",
      "region": "us-west-2",
      "node_count": 50,
      "created_at": "2024-01-01T00:00:00Z"
    }
  ]
}
```

#### Get Cluster Details

```http
GET /clusters/{cluster_name}
```

Response:

```json
{
  "name": "production-eks",
  "provider": "aws",
  "region": "us-west-2",
  "version": "1.28",
  "node_count": 50,
  "pod_count": 523,
  "status": "healthy"
}
```

#### Get Cluster Metrics

```http
GET /clusters/{cluster_name}/metrics
```

Query Parameters:

- `start_time` - ISO 8601 timestamp
- `end_time` - ISO 8601 timestamp
- `resolution` - Data resolution (1m, 5m, 1h, 1d)
- `metrics` - Comma-separated metric types

Response:

```json
{
  "cluster_name": "production-eks",
  "time_range": {
    "start": "2024-01-15T00:00:00Z",
    "end": "2024-01-15T12:00:00Z"
  },
  "metrics": {
    "cpu": {
      "datapoints": [
        {"timestamp": "2024-01-15T00:00:00Z", "value": 45.2},
        {"timestamp": "2024-01-15T00:05:00Z", "value": 46.8}
      ]
    },
    "memory": {
      "datapoints": [
        {"timestamp": "2024-01-15T00:00:00Z", "value": 68.5},
        {"timestamp": "2024-01-15T00:05:00Z", "value": 69.1}
      ]
    }
  }
}
```

#### Get Resources

```http
GET /clusters/{cluster_name}/resources
```

Query Parameters:

- `type` - Resource type (pods, nodes, deployments)
- `namespace` - Kubernetes namespace
- `labels` - Label selector (key=value)

Response:

```json
{
  "resources": [
    {
      "type": "Pod",
      "namespace": "default",
      "name": "nginx-7c5d7df5c8-xkz9w",
      "labels": {
        "app": "nginx"
      },
      "cpu_request": 0.1,
      "cpu_limit": 0.5,
      "memory_request": 134217728,
      "memory_limit": 536870912
    }
  ]
}
```

#### Get Cost Analysis

```http
GET /clusters/{cluster_name}/costs
```

Query Parameters:

- `period` - Time period (hour, day, week, month)
- `group_by` - Grouping (namespace, label, resource_type)

Response:

```json
{
  "total_cost": 1234.56,
  "currency": "USD",
  "period": "day",
  "breakdown": [
    {
      "category": "compute",
      "cost": 890.12,
      "percentage": 72.1
    },
    {
      "category": "storage",
      "cost": 234.44,
      "percentage": 19.0
    },
    {
      "category": "network",
      "cost": 110.00,
      "percentage": 8.9
    }
  ]
}
```

#### Get Recommendations

```http
GET /clusters/{cluster_name}/recommendations
```

Response:

```json
{
  "recommendations": [
    {
      "id": "rec-12345",
      "type": "right_sizing",
      "resource": "deployment/api-server",
      "namespace": "production",
      "current_cost": 150.00,
      "recommended_cost": 75.00,
      "monthly_savings": 2250.00,
      "confidence": 0.95,
      "actions": [
        {
          "type": "update_resource",
          "field": "spec.containers[0].resources.requests.cpu",
          "current_value": "1000m",
          "recommended_value": "500m"
        }
      ]
    }
  ]
}
```

### Error Responses

All errors follow a consistent format:

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Cluster 'unknown-cluster' not found",
    "details": {
      "cluster_name": "unknown-cluster"
    }
  }
}
```

Error Codes:

- `UNAUTHORIZED` - Invalid or missing API key
- `FORBIDDEN` - Insufficient permissions
- `RESOURCE_NOT_FOUND` - Resource doesn't exist
- `INVALID_REQUEST` - Malformed request
- `RATE_LIMITED` - Too many requests
- `INTERNAL_ERROR` - Server error

## Client Libraries

### Go Client

Installation:

```bash
go get github.com/antimetal/go-client
```

Usage:

```go
import (
    "github.com/antimetal/go-client"
    "context"
)

client := antimetal.NewClient("YOUR_API_KEY")

// Get cluster metrics
metrics, err := client.GetClusterMetrics(ctx, "production-eks", 
    antimetal.MetricsOptions{
        StartTime: time.Now().Add(-1 * time.Hour),
        EndTime:   time.Now(),
        Resolution: "5m",
    })

// Get recommendations
recommendations, err := client.GetRecommendations(ctx, "production-eks")
```

### Python Client

Installation:

```bash
pip install antimetal
```

Usage:

```python
from antimetal import Client
from datetime import datetime, timedelta

client = Client(api_key="YOUR_API_KEY")

# Get cluster metrics
metrics = client.get_cluster_metrics(
    "production-eks",
    start_time=datetime.now() - timedelta(hours=1),
    end_time=datetime.now(),
    resolution="5m"
)

# Get recommendations
recommendations = client.get_recommendations("production-eks")
for rec in recommendations:
    print(f"{rec.resource}: Save ${rec.monthly_savings}/month")
```

### Node.js Client

Installation:

```bash
npm install @antimetal/client
```

Usage:

```javascript
const { AntimetalClient } = require('@antimetal/client');

const client = new AntimetalClient({ apiKey: 'YOUR_API_KEY' });

// Get cluster metrics
const metrics = await client.getClusterMetrics('production-eks', {
    startTime: new Date(Date.now() - 3600000),
    endTime: new Date(),
    resolution: '5m'
});

// Get recommendations
const recommendations = await client.getRecommendations('production-eks');
```

## Rate Limiting

API requests are rate limited:

- **Default**: 1000 requests/hour
- **Burst**: 100 requests/minute
- **Per-cluster metrics**: 10 requests/minute

Rate limit information is included in response headers:

```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 950
X-RateLimit-Reset: 1705325400
```

## Pagination

List endpoints support pagination:

```http
GET /clusters/{cluster_name}/resources?page=2&per_page=100
```

Response includes pagination metadata:

```json
{
  "resources": [...],
  "pagination": {
    "page": 2,
    "per_page": 100,
    "total": 523,
    "total_pages": 6
  }
}
```

## Webhooks

Configure webhooks for real-time notifications:

```http
POST /webhooks
```

Request:

```json
{
  "url": "https://your-domain.com/webhook",
  "events": ["cost.anomaly", "resource.optimization"],
  "secret": "your-webhook-secret"
}
```

Webhook payload:

```json
{
  "event": "cost.anomaly",
  "timestamp": "2024-01-15T10:30:00Z",
  "cluster": "production-eks",
  "data": {
    "current_cost": 5000,
    "expected_cost": 3000,
    "anomaly_score": 0.92
  }
}
```

## API Versioning

The API uses URL versioning:

- Current version: `v1`
- Version in URL: `https://api.antimetal.com/v1/...`

Deprecated features include:

- `Sunset` header with deprecation date
- `Deprecation` header with deprecation notice

## SDK Configuration

### Environment Variables

```bash
export ANTIMETAL_API_KEY="your-api-key"
export ANTIMETAL_API_URL="https://api.antimetal.com/v1"
export ANTIMETAL_TIMEOUT="30s"
```

### Configuration File

```yaml
# .antimetal.yml
api_key: ${ANTIMETAL_API_KEY}
api_url: https://api.antimetal.com/v1
timeout: 30s
retry:
  max_attempts: 3
  backoff: exponential
```

## See Also

- [gRPC API](gRPC-API) - Detailed gRPC protocol
- [Integration Guide](Integration-Guide) - Integration examples
- [Resource Types](Resource-Types) - Data models
- [Configuration Guide](Configuration-Guide) - Client configuration
