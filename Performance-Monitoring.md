# Performance Monitoring

The System Agent includes a comprehensive performance monitoring system that collects system and hardware metrics from Linux hosts. This page covers the architecture, available collectors, and how to build custom collectors.

## Architecture Overview

The performance monitoring system follows a simplified, direct collector management pattern where the Hardware Manager works directly with collection configurations and collectors, without intermediate abstraction layers.

### Simplified Architecture

The system has been streamlined to remove unnecessary abstraction:

```mermaid
graph TD
    A[Hardware Manager] --> B[Collection Config]
    B --> C[Individual Collectors]
    C --> D[Metrics Bus]
    D --> E[Consumers/OTEL/Storage]

    F[Environment Package] --> B
    F --> |NodeName/ClusterName| B
```

Key architectural changes (v2.0.0+):

- **Direct Management**: Hardware Manager directly owns collection orchestration
- **No Intermediate Layer**: Removed the Performance Manager abstraction
- **Simplified Flow**: Collectors → Metrics Bus → Consumers
- **Environment Integration**: NodeName and ClusterName from centralized environment package
- **Cleaner Interfaces**: Each collector manages its own lifecycle

### Benefits of Simplified Architecture

The removal of the Performance Manager layer provides several advantages:

1. **Reduced Complexity**: Fewer layers of abstraction make the code easier to understand and maintain
2. **Direct Control**: Hardware Manager has direct control over collector lifecycle
3. **Clearer Data Flow**: Metrics flow directly from collectors to the bus without intermediate processing
4. **Easier Testing**: Individual collectors can be tested in isolation without manager dependencies
5. **Better Performance**: Eliminated unnecessary channel multiplexing and forwarding overhead
6. **Simpler Configuration**: CollectionConfig directly passed from environment to collectors

### Direct Collector Management

The Hardware Manager now works directly with collectors through collection configurations:

```go
// Hardware Manager accepts CollectionConfig directly
type HardwareManager struct {
    config     CollectionConfig
    collectors []Collector
    metricsbus chan MetricEvent
}

// CollectionConfig passed directly from environment
type CollectionConfig struct {
    NodeName     string  // From environment.GetNodeName()
    ClusterName  string  // From environment.GetClusterName()
    HostProcPath string  // /proc or /host/proc
    HostSysPath  string  // /sys or /host/sys
    HostDevPath  string  // /dev or /host/dev
}
```

### Collector Interfaces

```go
// One-shot data collection
type PointCollector interface {
    Collect(ctx context.Context) (any, error)
}

// Continuous streaming collection
type ContinuousCollector interface {
    Start(ctx context.Context) (<-chan any, error)
    Stop() error
}

// Each collector manages its own lifecycle
type Collector interface {
    Name() string
    MetricType() MetricType
    Capabilities() CollectorCapabilities
    // Direct collection methods
}
```

### Recent Architectural Changes

#### Pointer Type Standardization (v2.0.0+)

All collectors now return pointer slices for consistency and performance:

<!-- Source: https://github.com/antimetal/system-agent/blob/b85ec0e5c79d38f780b00dc24cff787acd16c390/pkg/performance/collectors/network.go -->

- **Before**: `[]NetworkStats`, `[]DiskInfo`, `[]NetworkInfo`
- **After**: `[]*NetworkStats`, `[]*DiskInfo`, `[]*NetworkInfo`

Benefits:

- Zero-copy distribution to multiple consumers
- Reduced memory allocation
- Consistent API across all collectors
- Fixed OTEL type assertion failures

#### ContinuousCollector Implementation

New continuous collector base implementation:

<!-- Source: https://github.com/antimetal/system-agent/blob/f7bde47c214ef7394ad11eff951387d4c2a41e2c/pkg/performance/continuous_collector.go -->

```go
type ContinuousCollectorBase struct {
    interval time.Duration
    status   CollectorStatus
    // Lifecycle management
    // Error handling
    // Metric emission
}
```

Features:

- Standardized lifecycle management
- Built-in error handling
- Configurable collection intervals
- Status tracking (Active/Disabled/Error)

## Available Collectors

### System Metrics

| Collector | Type | Source | Description |
|-----------|------|--------|-------------|
| [CPU](CPU-Collector) | Continuous | `/proc/stat` | CPU usage, time distribution |
| [Memory](Memory-Collector) | Continuous | `/proc/meminfo` | Memory usage, buffers, cache |
| [Load](Load-Collector) | Continuous | `/proc/loadavg` | System load averages |
| [Network](Network-Collector) | Continuous | `/proc/net/dev` | Interface statistics |
| [Disk](Disk-Collector) | Continuous | `/proc/diskstats` | Disk I/O statistics |
| [TCP](TCP-Collector) | Continuous | `/proc/net/tcp*` | TCP connection states |
| [Process](Process-Collector) | Continuous | `/proc/[pid]/` | Per-process metrics |
| [Kernel](Kernel-Collector) | Continuous | `/dev/kmsg` | Kernel messages |

### Hardware Information

| Collector | Type | Source | Description |
|-----------|------|--------|-------------|
| [CPU Info](CPU-Info-Collector) | Once | `/proc/cpuinfo` | CPU details, cores, features |
| [Memory Info](Memory-Info-Collector) | Once | `/proc/meminfo` | Total memory, types |
| [Disk Info](Disk-Info-Collector) | Once | `/sys/block/*/` | Disk hardware details |
| [Network Info](Network-Info-Collector) | Once | `/sys/class/net/*/` | Network interface details |
| [NUMA](NUMA-Collector) | Once | `/sys/devices/system/node/` | NUMA topology |

### Advanced Collectors

| Collector | Type | Source | Description |
|-----------|------|--------|-------------|
| [Execsnoop](Execsnoop-Collector) | Continuous | eBPF | Process execution tracking |

## Collector Implementation

### Basic Collector Structure

```go
package collectors

import (
    "context"
    "fmt"
    "path/filepath"
    
    "github.com/go-logr/logr"
    "github.com/antimetal/system-agent/pkg/performance"
)

// Compile-time interface check
var _ performance.Collector = (*CustomCollector)(nil)

type CustomCollector struct {
    performance.BaseCollector
    // Collector-specific fields
    dataPath string
}

// Constructor follows standard pattern with direct config
func NewCustomCollector(logger logr.Logger, config CollectionConfig) (*CustomCollector, error) {
    // Validate paths are absolute
    if !filepath.IsAbs(config.HostProcPath) {
        return nil, fmt.Errorf("HostProcPath must be absolute: %q", config.HostProcPath)
    }

    // Define capabilities - collectors self-document their requirements
    capabilities := CollectorCapabilities{
        SupportsOneShot:    true,
        SupportsContinuous: false,
        RequiresRoot:       false,
        RequiresEBPF:       false,
        MinKernelVersion:   "2.6.0",
    }

    return &CustomCollector{
        BaseCollector: NewBaseCollector(
            MetricTypeCustom,
            "custom",
            logger,
            config,  // Direct config from environment
            capabilities,
        ),
        dataPath: filepath.Join(config.HostProcPath, "custom_data"),
        nodeName: config.NodeName,      // Available from environment
        clusterName: config.ClusterName, // Available from environment
    }, nil
}

// Implement collection logic
func (c *CustomCollector) Collect(ctx context.Context) (any, error) {
    // Read data from filesystem
    data, err := os.ReadFile(c.dataPath)
    if err != nil {
        return nil, fmt.Errorf("failed to read %s: %w", c.dataPath, err)
    }
    
    // Parse and return structured data
    return c.parseData(data)
}
```

### Continuous Collector Pattern

```go
type ContinuousCustomCollector struct {
    performance.BaseContinuousCollector
    interval time.Duration
    ch       chan any
    stopped  chan struct{}
}

func (c *ContinuousCustomCollector) Start(ctx context.Context) (<-chan any, error) {
    if c.Status() != performance.CollectorStatusDisabled {
        return nil, fmt.Errorf("collector already running")
    }
    
    c.SetStatus(performance.CollectorStatusActive)
    c.ch = make(chan any)
    c.stopped = make(chan struct{})
    
    go c.runCollection(ctx)
    return c.ch, nil
}

func (c *ContinuousCustomCollector) Stop() error {
    if c.stopped != nil {
        close(c.stopped)
        c.stopped = nil
    }
    
    time.Sleep(10 * time.Millisecond) // Allow goroutine to exit
    
    if c.ch != nil {
        close(c.ch)
        c.ch = nil
    }
    
    c.SetStatus(performance.CollectorStatusDisabled)
    return nil
}

func (c *ContinuousCustomCollector) runCollection(ctx context.Context) {
    ticker := time.NewTicker(c.interval)
    defer ticker.Stop()
    
    for {
        select {
        case <-ctx.Done():
            return
        case <-c.stopped:
            return
        case <-ticker.C:
            data, err := c.collect(ctx)
            if err != nil {
                c.Logger().Error(err, "Collection failed")
                continue
            }
            
            select {
            case c.ch <- data:
            case <-ctx.Done():
                return
            case <-c.stopped:
                return
            }
        }
    }
}
```

### Creating and Using Collectors

Without the intermediate Performance Manager, collectors are now created and managed directly:

```go
// Direct collector creation by Hardware Manager
func (h *HardwareManager) initializeCollectors() error {
    // Create collectors with config from environment
    cpuCollector := collectors.NewCPUCollector(h.logger, h.config)
    memCollector := collectors.NewMemoryCollector(h.logger, h.config)

    // Start collectors directly
    cpuChan, err := cpuCollector.Start(h.ctx)
    if err != nil {
        return err
    }

    // Route metrics directly to bus
    go h.routeMetrics(cpuChan)

    h.collectors = append(h.collectors, cpuCollector, memCollector)
    return nil
}

// Direct metrics routing
func (h *HardwareManager) routeMetrics(ch <-chan any) {
    for metric := range ch {
        h.metricsbus <- MetricEvent{
            Type: detectMetricType(metric),
            Data: metric,
            Timestamp: time.Now(),
        }
    }
}
```

## Data Types

### CPU Metrics

```go
type CPUStats struct {
    User        uint64            // Time in user mode
    Nice        uint64            // Time in user mode (nice)
    System      uint64            // Time in system mode
    Idle        uint64            // Time idle
    IOWait      uint64            // Time waiting for I/O
    IRQ         uint64            // Time servicing interrupts
    SoftIRQ     uint64            // Time servicing soft interrupts
    Steal       uint64            // Time stolen by hypervisor
    Guest       uint64            // Time running guest OS
    GuestNice   uint64            // Time running nice guest OS
    PerCPU      []CPUCoreStat    // Per-core statistics
}
```

### Memory Metrics

```go
type MemoryStats struct {
    Total          uint64  // Total memory
    Free           uint64  // Free memory
    Available      uint64  // Available memory
    Buffers        uint64  // Buffer cache
    Cached         uint64  // Page cache
    SwapTotal      uint64  // Total swap
    SwapFree       uint64  // Free swap
    Dirty          uint64  // Dirty pages
    Writeback      uint64  // Pages being written
    AnonPages      uint64  // Anonymous pages
    Mapped         uint64  // Mapped pages
    Shmem          uint64  // Shared memory
    KernelStack    uint64  // Kernel stack
    PageTables     uint64  // Page table pages
    HugePages      HugePagesStats
}
```

### Network Metrics

```go
type NetworkStats struct {
    Interfaces []InterfaceStats
}

type InterfaceStats struct {
    Name         string
    RxBytes      uint64  // Received bytes
    RxPackets    uint64  // Received packets
    RxErrors     uint64  // Receive errors
    RxDropped    uint64  // Dropped packets
    TxBytes      uint64  // Transmitted bytes
    TxPackets    uint64  // Transmitted packets
    TxErrors     uint64  // Transmit errors
    TxDropped    uint64  // Dropped packets
    Collisions   uint64  // Collisions
    CarrierLoss  uint64  // Carrier losses
}
```

## Error Handling

Collectors must distinguish between critical and optional data:

```go
func (c *NetworkCollector) collectNetworkStats() (*NetworkStats, error) {
    // Critical file - return error if missing
    procNetDev, err := os.Open(c.procNetDevPath)
    if err != nil {
        return nil, fmt.Errorf("failed to open %s: %w", c.procNetDevPath, err)
    }
    defer procNetDev.Close()
    
    stats := &NetworkStats{}
    scanner := bufio.NewScanner(procNetDev)
    
    for scanner.Scan() {
        iface, err := c.parseInterface(scanner.Text())
        if err != nil {
            // Log but continue - don't fail on single interface
            c.Logger().V(2).Info("Failed to parse interface", "error", err)
            continue
        }
        
        // Optional metadata - graceful degradation
        if metadata, err := c.readInterfaceMetadata(iface.Name); err == nil {
            iface.Metadata = metadata
        } else {
            c.Logger().V(2).Info("Metadata unavailable", "interface", iface.Name)
        }
        
        stats.Interfaces = append(stats.Interfaces, iface)
    }
    
    return stats, scanner.Err()
}
```

## Testing Collectors

### Test Structure

```go
func TestCustomCollector_Collect(t *testing.T) {
    tests := []struct {
        name        string
        procContent string
        wantError   bool
        validate    func(t *testing.T, result any)
    }{
        {
            name: "valid data",
            procContent: "valid test data",
            validate: func(t *testing.T, result any) {
                stats, ok := result.(*CustomStats)
                require.True(t, ok)
                assert.Equal(t, expectedValue, stats.Value)
            },
        },
        {
            name:      "malformed data",
            procContent: "invalid",
            wantError: true,
        },
    }
    
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            collector, procPath, _ := createTestCollector(t, tt.procContent)
            result, err := collector.Collect(context.Background())
            
            if tt.wantError {
                assert.Error(t, err)
                return
            }
            
            require.NoError(t, err)
            if tt.validate != nil {
                tt.validate(t, result)
            }
        })
    }
}
```

## Performance Considerations

### Efficient File Reading

```go
// Good: Read once, parse in memory
data, err := os.ReadFile(path)
if err != nil {
    return nil, err
}
return parseData(data), nil

// Bad: Multiple reads of same file
value1 := readLineFromFile(path, 1)
value2 := readLineFromFile(path, 2)
```

### Memory Management

```go
// Pre-allocate slices when size is known
interfaces := make([]InterfaceStats, 0, estimatedCount)

// Reuse buffers for parsing
var buffer bytes.Buffer
for _, line := range lines {
    buffer.Reset()
    // Use buffer...
}
```

### Concurrent Collection

```go
// Collect from multiple sources concurrently
var wg sync.WaitGroup
results := make(chan CollectorResult, len(collectors))

for _, collector := range collectors {
    wg.Add(1)
    go func(c Collector) {
        defer wg.Done()
        result, err := c.Collect(ctx)
        results <- CollectorResult{Data: result, Error: err}
    }(collector)
}

wg.Wait()
close(results)
```

## Container Considerations

When running in containers, filesystem paths differ:

```go
// Environment variables for container paths
HOST_PROC := os.Getenv("HOST_PROC")  // Default: /host/proc
HOST_SYS := os.Getenv("HOST_SYS")    // Default: /host/sys

// Container volume mounts
volumes:
  - /proc:/host/proc:ro
  - /sys:/host/sys:ro
```

## eBPF Collectors

For kernel-level monitoring:

```go
// eBPF program in C
//go:embed execsnoop.bpf.c
var execsnoopProgram string

// Load and attach eBPF program
spec, err := ebpf.LoadCollectionSpecFromReader(bytes.NewReader(execsnoopProgram))
if err != nil {
    return nil, fmt.Errorf("failed to load eBPF program: %w", err)
}

coll, err := ebpf.NewCollection(spec)
if err != nil {
    return nil, fmt.Errorf("failed to create eBPF collection: %w", err)
}
```

## Integration with Agent

Collectors are now managed directly by the Hardware Manager with configuration from the environment:

```yaml
# Configuration
hardware:
  enabled: true
  collection:
    interval: 60s
    collectors:
      - cpu
      - memory
      - network
      - disk
      - custom  # Your custom collector

# Environment automatically provides
# - NodeName from environment.GetNodeName()
# - ClusterName from environment.GetClusterName()
```

The simplified flow:

1. Hardware Manager receives CollectionConfig
2. Creates collectors directly with config
3. Collectors emit metrics to the metrics bus
4. Consumers (OTEL, storage, etc.) read from the bus

## Best Practices

1. **Path Handling**
   - Always validate paths are absolute
   - Use filepath.Join for path construction
   - Handle container vs host paths

2. **Error Handling**
   - Fail fast on critical errors
   - Graceful degradation for optional data
   - Clear error messages with context

3. **Performance**
   - Minimize file system operations
   - Cache static information
   - Use efficient parsing techniques

4. **Testing**
   - Mock filesystem for unit tests
   - Test error conditions
   - Validate container compatibility

## Next Steps

- [Custom Collectors](Custom-Collectors) - Detailed guide for building collectors
- [Performance Metrics](Performance-Metrics) - Complete metrics reference
- [Architecture Overview](Architecture-Overview) - System design

---

*For collector examples, see [`pkg/performance/collectors/`](https://github.com/antimetal/system-agent/tree/main/pkg/performance/collectors)*
