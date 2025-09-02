# Implementation Guide

> ⚠️ **DRAFT/WIP**: This guide describes features in development. Not yet available in main branch.
>
> **Branch**: `mem_monitor` | **Status**: Implementation pending

[[← Back to Memory Monitoring Overview|Memory-Monitoring/Overview]]

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Building eBPF Programs](#building-ebpf-programs)
3. [Go Collector Implementation](#go-collector-implementation)
4. [Deployment Configuration](#deployment-configuration)
5. [Testing and Validation](#testing-and-validation)
6. [Troubleshooting](#troubleshooting)

## Prerequisites

### System Requirements

```bash
# Check kernel version (need 5.8+)
uname -r

# Verify BTF support
ls /sys/kernel/btf/vmlinux

# Check kmem:rss_stat tracepoint
sudo ls /sys/kernel/debug/tracing/events/kmem/rss_stat/
```

### Required Capabilities

For Kubernetes deployment:

```yaml
securityContext:
  capabilities:
    add:
    - SYS_ADMIN  # For BPF programs
    - BPF        # For BPF operations (kernel 5.8+)
```

## Building eBPF Programs

### Generate Bindings

```bash
# From mem_monitor branch
git checkout mem_monitor

# Generate Go bindings for all detectors
make generate-ebpf-bindings

# Files generated:
# - pkg/performance/collectors/memgrowth_bpfel.go
# - pkg/performance/collectors/memgrowth_rss_ratio_bpfel.go  
# - pkg/performance/collectors/memgrowth_thresholds_bpfel.go
```

### Build eBPF Objects

```bash
# Build all eBPF programs
make build-ebpf

# Verify compilation
ls -la ebpf/build/*.bpf.o
```

## Go Collector Implementation

> 🚧 **Note**: Go collector is not yet implemented. This section shows the planned design.

### Planned Structure

```go
package collectors

type MemoryGrowthMonitor struct {
    // eBPF objects for each detector
    linearRegression *memgrowthObjects
    rssRatio        *memgrowthRssRatioObjects
    thresholds      *memgrowthThresholdsObjects
    
    // Configuration
    config          MemoryMonitorConfig
}
```

### Configuration Interface

```go
type MemoryMonitorConfig struct {
    // Detector selection
    EnableLinearRegression bool
    EnableRSSRatio        bool
    EnableThresholds      bool
    
    // Global settings
    MinRSSThreshold      uint64  // Default: 10MB
    ConfidenceThreshold  uint8   // Default: 60/100
}
```

## Deployment Configuration

### Kubernetes DaemonSet

> 🚧 **Note**: Deployment manifests not yet created

```yaml
# Planned configuration
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: antimetal-agent
  namespace: antimetal-system
spec:
  template:
    spec:
      containers:
      - name: agent
        env:
        - name: ENABLE_MEMORY_MONITOR
          value: "true"
        - name: MEMORY_MONITOR_DETECTORS
          value: "linear,ratio,threshold"
```

### Configuration Options

```yaml
# config/memory-monitor.yaml (planned)
memoryMonitor:
  enabled: true
  
  detectors:
    linearRegression: true
    rssRatio: true
    thresholds: true
  
  # Thresholds
  minRssThreshold: 10485760  # 10MB
  confidenceThreshold: 60    # 0-100
```

## Testing and Validation

### Available Test Simulators

The following test programs are available in `test/memory-leak-simulators/`:

| Simulator | Target Detector | Purpose |
|-----------|----------------|---------|
| `vsz_divergence.c` | Threshold | Test VSZ/RSS ratio detection |
| `monotonic_growth.c` | Threshold | Test 5-minute monotonic growth |
| `anon_ratio.c` | RSS Ratio | Test anonymous memory threshold |
| `combined_leak.c` | All three | Trigger all detectors |
| `cache_growth.c` | False positive | Should NOT trigger |

### Running Tests

```bash
cd test/memory-leak-simulators

# Build test programs
make build-tests

# Run individual test
./bin/vsz_divergence

# Monitor eBPF output (in another terminal)
sudo cat /sys/kernel/debug/tracing/trace_pipe | grep memgrowth
```

### Validation with BPFtool

```bash
# Check loaded programs
sudo bpftool prog list | grep memgrowth

# Inspect process states map
sudo bpftool map dump name process_states

# Check ring buffer for events
sudo bpftool map dump name events
```

## Troubleshooting

### Common Issues

#### BPF Program Load Failures

```bash
# Error: permission denied
# Fix: Add CAP_BPF capability or run as root

# Error: invalid BTF
# Fix: Ensure kernel has BTF support (CONFIG_DEBUG_INFO_BTF=y)

# Error: program too large
# Fix: Increase complexity limit
sysctl -w net.core.bpf_jit_limit=1000000000
```

#### Missing Events

```bash
# Verify tracepoint is active
sudo perf stat -e kmem:rss_stat -a sleep 1

# Check if programs are attached
sudo bpftool prog show | grep trace_rss_stat

# Look for ring buffer drops
sudo bpftool map dump name events | grep -i drop
```

#### High False Positive Rate

Adjust thresholds in configuration:

- Increase `confidenceThreshold` from 60 to 80
- Increase `linearRegression.r2Threshold` from 900 to 950
- Increase `rssRatio.anonThreshold` from 800 to 850

### Debug Mode

Enable verbose logging:

```bash
# Set environment variable
export MEMORY_MONITOR_DEBUG=1

# Run agent with debug output
./bin/antimetal-agent 2>&1 | grep -i memory
```

## Performance Monitoring

### CPU Overhead

```bash
# Monitor BPF program CPU usage
sudo bpftool prog profile name trace_rss_stat duration 10

# Check agent CPU usage
top -p $(pgrep antimetal-agent)
```

### Memory Usage

```bash
# Check BPF maps memory
sudo bpftool map show | grep memgrowth

# Agent memory usage
cat /proc/$(pgrep antimetal-agent)/status | grep VmRSS
```

## Next Steps

1. [[Testing Methodology]] - Detailed testing procedures
2. [[Troubleshooting]] - Advanced debugging techniques
3. Detector documentation:
   - [[Linear Regression Detector]]
   - [[RSS Ratio Detector]]
   - [[Threshold Detector]]

## Questions?

For implementation questions:

- Check the `mem_monitor` branch code
- Open an issue with `[WIP]` prefix
- Contact the development team

---
*Last updated: 2025-01-19 | Branch: `mem_monitor` | Status: DRAFT*
