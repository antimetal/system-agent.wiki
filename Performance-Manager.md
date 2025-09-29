# Performance Manager

The Performance Manager (`internal/perf/manager`) coordinates the lifecycle of performance collectors based on dynamic configuration from the Configuration Manager. It replaced the previous direct Hardware Manager → Collector approach with a more flexible, configuration-driven system.

## Overview

The Performance Manager acts as an orchestration layer between the Configuration Manager and performance collectors, handling:

- Dynamic collector enablement/disablement
- Configuration updates and versioning
- Collector lifecycle management
- Event aggregation and routing to the metrics pipeline

## Architecture

```mermaid
graph TD
    CM[Configuration Manager<br/>internal/config]
    PM[Performance Manager<br/>internal/perf/manager]
    REG[Collector Registry<br/>pkg/performance/registry]
    COL1[CPU Collector]
    COL2[Memory Collector]
    COL3[Disk Collector]
    MERGER[Event Merger<br/>pkg/channel]
    ROUTER[Metrics Router<br/>internal/metrics]

    CM -->|Config Instances| PM
    PM -->|Get Factory| REG
    PM -->|Start/Stop| COL1
    PM -->|Start/Stop| COL2
    PM -->|Start/Stop| COL3
    COL1 -->|Events| MERGER
    COL2 -->|Events| MERGER
    COL3 -->|Events| MERGER
    MERGER -->|Aggregated Events| ROUTER
```

## Key Components

### Manager Structure

```go
type Manager struct {
    wg                  sync.WaitGroup
    logger              logr.Logger
    configLoader        config.Loader
    router              metrics.Router
    perfEvents          *channel.Merger[performance.Event]
    runningCollectors   map[string]*collectorInstance
    runningCollectorsMu sync.RWMutex
    procPath            string
    sysPath             string
    devPath             string
}
```

### Collector Instance

Each running collector is tracked with version information for configuration management:

```go
type collectorInstance struct {
    version string              // Config version
    cancel  context.CancelFunc  // Lifecycle control
}
```

## Configuration Integration

The Performance Manager subscribes to configuration updates from the Configuration Manager:

1. **Subscription**: Listens for `AgentCollector` configuration instances
2. **Version Tracking**: Each collector configuration has a version for change detection
3. **Dynamic Updates**: Collectors are started/stopped based on configuration changes
4. **Graceful Transitions**: Old collectors are stopped before starting new versions

### Configuration Flow

```
Config Manager → Performance Manager → Collector Factory → Running Collector
     ↓                    ↓                                      ↓
  Config v1          Track Version                          Send Events
     ↓                    ↓                                      ↓
  Config v2          Stop Old/Start New                    Event Merger
```

## Collector Lifecycle

### Starting a Collector

1. Receive configuration instance from Config Manager
2. Check if collector is already running (by name and version)
3. Get collector factory from registry
4. Create collector with configuration
5. Start collector in separate goroutine
6. Track collector instance with version

### Stopping a Collector

1. Configuration expires or is updated
2. Look up running collector by name
3. Cancel collector context
4. Wait for graceful shutdown
5. Remove from running collectors map

### Code Example

```go
func (m *Manager) startCollector(ctx context.Context, config config.Instance) (context.CancelFunc, error) {
    cfg := config.Data.(*agentv1.AgentCollector)

    // Get collector factory from registry
    factory, err := performance.GetCollector(performance.MetricType(cfg.Name))
    if err != nil {
        return nil, fmt.Errorf("collector %s not found: %w", cfg.Name, err)
    }

    // Build collection config
    collectionCfg := m.buildCollectionConfig(cfg)

    // Create collector instance
    collector, err := factory(m.logger, collectionCfg)
    if err != nil {
        return nil, fmt.Errorf("failed to create collector %s: %w", cfg.Name, err)
    }

    // Start collector with cancellable context
    collectorCtx, cancel := context.WithCancel(ctx)
    eventChan, err := collector.Start(collectorCtx)
    if err != nil {
        cancel()
        return nil, fmt.Errorf("failed to start collector %s: %w", cfg.Name, err)
    }

    // Forward events to merger
    m.perfEvents.Add(eventChan)

    return cancel, nil
}
```

## Event Aggregation

The Performance Manager uses a channel merger to aggregate events from all running collectors:

- **Event Merger**: `pkg/channel/Merger` combines multiple event channels
- **Non-blocking**: Events are forwarded without blocking collectors
- **Ordered Delivery**: Events maintain order within each collector
- **Fan-in Pattern**: Multiple collectors → Single event stream

## Integration Points

### With Configuration Manager

- Subscribes to `AgentCollector` configurations
- Implements `config.Subscriber` interface
- Handles configuration versions and updates

### With Metrics Router

- Forwards aggregated performance events
- Maintains single connection to router
- Handles backpressure from consumers

### With Collector Registry

- Uses factory pattern for collector creation
- Supports all registered collector types
- Extensible for new collectors

## Manager Lifecycle

### Startup

1. Create manager with config loader and metrics router
2. Subscribe to configuration updates
3. Start event collector goroutine
4. Start configuration manager goroutine
5. Wait for initial configuration

### Shutdown

1. Context cancellation triggers shutdown
2. Stop all running collectors gracefully
3. Wait for goroutines to complete
4. Close event channels
5. Return control to manager

## Configuration Options

The Performance Manager can be configured with:

```go
// Path overrides for testing
WithProcPath("/custom/proc")
WithSysPath("/custom/sys")
WithDevPath("/custom/dev")

// Custom logger
WithLogger(customLogger)
```

## Error Handling

- **Collector Failures**: Individual collector failures don't affect others
- **Configuration Errors**: Logged but don't crash the manager
- **Recovery**: Failed collectors can be restarted on next config update
- **Graceful Degradation**: System continues with available collectors

## Testing

The Performance Manager includes comprehensive tests:

- Unit tests for lifecycle management
- Integration tests with mock config manager
- Concurrent collector management tests
- Configuration update scenarios

## Migration from v1.0

In v1.0, the Hardware Manager directly managed collectors. The v2.0 Performance Manager provides:

- **Dynamic Configuration**: No hardcoded collector list
- **Version Management**: Configuration versioning support
- **Better Separation**: Clear boundaries between concerns
- **Flexible Deployment**: Enable/disable collectors at runtime

## Source Code

The implementation is located at:

- Manager: `internal/perf/manager/manager.go`
- Tests: `internal/perf/manager/manager_test.go`

## Related Documentation

- [Configuration Management](Configuration-Management.md) - Config system architecture
- [Performance Collectors](Performance-Collectors.md) - Collector implementation
- [Metrics Pipeline](Metrics-Pipeline-Architecture.md) - Event routing
- [Architecture Overview](Architecture-Overview.md) - System architecture
