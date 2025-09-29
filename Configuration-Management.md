# Configuration Management

The Configuration Management system (`internal/config`) provides dynamic configuration capabilities for the Antimetal Agent, enabling runtime updates to collector settings, thresholds, and behavior without requiring agent restarts.

## Overview

The configuration system supports multiple configuration sources and provides a subscription-based model for components to receive configuration updates. It manages configuration versioning, validation, and lifecycle.

## Architecture

```mermaid
graph TD
    FS[File System Loader<br/>internal/config/fs.go]
    AMS[AMS Loader<br/>internal/config/ams.go]
    MGR[Config Manager<br/>internal/config/manager.go]
    SUB1[Performance Manager<br/>Subscriber]
    SUB2[Future Component<br/>Subscriber]

    FS -->|Config Instances| MGR
    AMS -->|Config Stream| MGR
    MGR -->|Subscribe| SUB1
    MGR -->|Subscribe| SUB2

    subgraph Loaders
        FS
        AMS
    end

    subgraph Manager
        MGR
        STORE[Instance Store]
        SUBS[Subscriptions]
    end
```

## Core Components

### Configuration Manager

The central coordinator that manages configuration lifecycle:

```go
type Manager struct {
    mu            sync.RWMutex
    loader        Loader
    logger        logr.Logger
    subscriptions map[string][]Subscription
    instances     map[string]Instance
    stopCh        chan struct{}
}
```

### Configuration Instance

Represents a single configuration with version tracking:

```go
type Instance struct {
    ID        string
    Name      string
    Version   string
    Data      proto.Message
    CreatedAt time.Time
    UpdatedAt time.Time
    Status    InstanceStatus
}

type InstanceStatus string

const (
    InstanceStatusActive  InstanceStatus = "active"
    InstanceStatusExpired InstanceStatus = "expired"
)
```

### Configuration Loaders

#### File System Loader

Loads configuration from local files for development and static deployments:

```go
type FSLoader struct {
    path   string
    logger logr.Logger
}
```

Features:

- Watches directory for changes
- Supports YAML and JSON formats
- Hot-reload on file changes
- Development-friendly

#### AMS (Antimetal Management Service) Loader

Streams configuration from the central management service:

```go
type AMSLoader struct {
    client   amsv1.AgentManagementServiceClient
    logger   logr.Logger
    apiKey   string
    maxAge   time.Duration
}
```

Features:

- gRPC streaming for real-time updates
- Automatic reconnection
- Version negotiation
- Production deployment

## Subscription Model

Components subscribe to configuration types they're interested in:

### Subscription Interface

```go
type Subscription struct {
    TypeURL  string
    Callback func(Instance)
}

type Subscriber interface {
    OnConfigUpdate(instance Instance)
    GetSubscribedTypes() []string
}
```

### Subscription Flow

1. **Registration**: Component registers subscription with type filter
2. **Notification**: Manager notifies on matching configuration
3. **Version Check**: Subscriber checks if version changed
4. **Apply**: Subscriber applies new configuration
5. **Acknowledgment**: Subscriber confirms application

### Example Subscription

```go
// Performance Manager subscribing to collector configs
func (m *Manager) Start(ctx context.Context) error {
    subscription := config.Subscription{
        TypeURL: "antimetal.agent.v1.AgentCollector",
        Callback: m.handleCollectorConfig,
    }

    m.configLoader.Subscribe(subscription)
    return nil
}

func (m *Manager) handleCollectorConfig(instance config.Instance) {
    // Check if this is a new version
    if existing, ok := m.collectors[instance.Name]; ok {
        if existing.version == instance.Version {
            return // No change
        }
        // Stop old collector
        existing.cancel()
    }

    // Start new collector with updated config
    m.startCollector(ctx, instance)
}
```

## Configuration Types

### Agent Collector Configuration

Used by Performance Manager for collector settings:

```protobuf
message AgentCollector {
    string name = 1;
    bool enabled = 2;
    google.protobuf.Duration interval = 3;
    map<string, string> settings = 4;
}
```

### Future Configuration Types

The system is extensible for additional configuration types:

- Alert thresholds
- Sampling rates
- Feature flags
- Runtime parameters

## Configuration Lifecycle

### Loading Phase

```mermaid
sequenceDiagram
    participant Loader
    participant Manager
    participant Subscriber

    Loader->>Manager: LoadAll()
    Manager->>Manager: Validate configs
    Manager->>Manager: Store instances
    Manager->>Subscriber: Notify(instance)
    Subscriber->>Subscriber: Apply config
```

### Update Phase

```mermaid
sequenceDiagram
    participant Loader
    participant Manager
    participant Subscriber

    Loader->>Manager: ConfigUpdate(instance)
    Manager->>Manager: Compare version
    Manager->>Manager: Update store
    Manager->>Subscriber: Notify(updated)
    Subscriber->>Subscriber: Stop old
    Subscriber->>Subscriber: Start new
```

## Implementation Details

### Manager Operations

```go
// Create a new configuration manager
func NewManager(opts ...Option) (*Manager, error)

// Start watching for configuration changes
func (m *Manager) Start(ctx context.Context) error

// Subscribe to configuration updates
func (m *Manager) Subscribe(sub Subscription) error

// Get current configuration instance
func (m *Manager) GetInstance(name string) (Instance, bool)

// List all active instances
func (m *Manager) ListInstances() []Instance
```

### Loader Interface

```go
type Loader interface {
    // Load all configurations
    LoadAll(ctx context.Context) ([]Instance, error)

    // Watch for changes
    Watch(ctx context.Context) (<-chan Instance, error)

    // Validate configuration
    Validate(instance Instance) error
}
```

## Command-Line Flags

The configuration system is controlled via command-line flags:

```bash
# File System Loader
--config-loader=fs
--config-fs-path=/etc/antimetal/agent

# AMS Loader
--config-loader=ams
--config-ams-addr=ams.antimetal.com:443
--config-ams-secure=true
--config-ams-api-key=<key>
```

## Error Handling

### Validation Errors

- Invalid configuration format
- Missing required fields
- Type mismatches
- Logged but don't stop the agent

### Loader Failures

- Network issues (AMS)
- File read errors (FS)
- Retry with exponential backoff
- Fall back to last known good config

### Subscription Errors

- Subscriber panics are recovered
- Failed updates don't affect other subscribers
- Errors logged with context

## Testing

### Unit Tests

- Mock loaders for testing
- Configuration validation tests
- Subscription delivery tests
- Concurrent update tests

### Integration Tests

- File system watcher tests
- gRPC streaming tests
- Multi-subscriber scenarios
- Configuration migration tests

## Best Practices

### For Configuration Consumers

1. **Version Checking**: Always compare versions before applying
2. **Graceful Updates**: Stop old resources before starting new
3. **Validation**: Validate configuration before applying
4. **Error Recovery**: Handle configuration errors gracefully
5. **Idempotency**: Make configuration application idempotent

### For Configuration Authors

1. **Backward Compatibility**: Maintain compatibility when possible
2. **Versioning**: Use semantic versioning for changes
3. **Documentation**: Document all configuration fields
4. **Defaults**: Provide sensible defaults
5. **Validation**: Define clear validation rules

## Migration Guide

### From Static Configuration

Before (v1.0):

```go
// Hardcoded in main.go
collectors := []string{"cpu", "memory", "disk"}
interval := 30 * time.Second
```

After (v2.0):

```yaml
# /etc/antimetal/agent/collectors.yaml
- name: cpu
  enabled: true
  interval: 30s
- name: memory
  enabled: true
  interval: 30s
```

### From Environment Variables

Before:

```bash
AGENT_COLLECTORS=cpu,memory,disk
AGENT_INTERVAL=30s
```

After:

```go
// Dynamic configuration via AMS or files
// No environment variables needed
```

## Security Considerations

1. **API Key Protection**: AMS API keys are sensitive
2. **File Permissions**: Config files should be readable only by agent
3. **Validation**: All inputs must be validated
4. **TLS**: AMS connection uses TLS by default
5. **Secrets**: Never log sensitive configuration values

## Future Enhancements

- **Hot Reload**: Zero-downtime configuration updates
- **A/B Testing**: Gradual rollout of configurations
- **Webhooks**: External configuration triggers
- **UI Integration**: Web-based configuration management
- **Audit Logging**: Track all configuration changes

## Source Code

- Manager: `internal/config/manager.go`
- FS Loader: `internal/config/fs.go`
- AMS Loader: `internal/config/ams.go`
- Types: `internal/config/types.go`
- Tests: `internal/config/*_test.go`

## Related Documentation

- [Performance Manager](Performance-Manager.md) - Primary configuration consumer
- [Architecture Overview](Architecture-Overview.md) - System architecture
- [API Reference](API-Reference.md) - Configuration protobuf definitions
