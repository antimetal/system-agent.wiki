# Kernel Collector

## Overview

The Kernel Collector monitors and streams kernel messages from the Linux kernel's ring buffer via `/dev/kmsg`. This continuous collector provides real-time insights into kernel-level events, errors, warnings, and system behavior with complete context. It's particularly valuable for:

- **System Diagnostics**: Identifying hardware failures, driver issues, and kernel panics
- **Security Monitoring**: Detecting kernel-level security events and anomalies
- **Performance Analysis**: Understanding system bottlenecks and resource constraints
- **Troubleshooting**: Correlating application issues with kernel events

The collector uses an "emit all then tail" approach: on startup, it immediately emits ALL available kernel messages to provide complete historical context, then continuously tails for new messages in real-time. This ensures consumers always have the full picture of kernel activity.

## Technical Details

| Property | Value |
|----------|-------|
| **MetricType** | `MetricTypeKernel` ("kernel") |
| **Collection Mode** | Continuous only |
| **Data Sources** | `/dev/kmsg`, `/proc/stat` |
| **Platform** | Linux only |
| **Availability** | System Agent v1.0.0+ |

### Capabilities

```go
CollectorCapabilities{
    SupportsOneShot:    false,  // Continuous only
    SupportsContinuous: true,   // Always streaming
    RequiresRoot:       true,   // /dev/kmsg requires CAP_SYSLOG or root
    RequiresEBPF:       false,
    MinKernelVersion:   "3.5.0" // /dev/kmsg introduced in Linux 3.5
}
```

### Collection Behavior

- **Startup**: Emits ALL available kernel messages immediately for complete context
- **Runtime**: Continuously tails for new messages in real-time
- **Buffer Size**: 8KB for reading kernel messages
- **Channel Buffer**: 100 messages for streaming

## Collected Metrics

| Field | Type | Description | Example |
|-------|------|-------------|---------|
| `Timestamp` | time.Time | Absolute time when message was generated | 2024-01-15 10:30:45.123456 |
| `Facility` | uint8 | Syslog facility (priority >> 3) | 0 (kernel) |
| `Severity` | uint8 | Message severity level (0-7) | 6 (INFO) |
| `SequenceNum` | uint64 | Kernel sequence number | 12345 |
| `Message` | string | Raw kernel message text | "usb 1-1: new high-speed USB device..." |
| `Subsystem` | string | Parsed kernel subsystem | "usb", "ext4", "network" |
| `Device` | string | Parsed device identifier | "1-1", "sda1", "eth0" |

### Severity Levels

- `0` - KERN_EMERG: System is unusable
- `1` - KERN_ALERT: Action must be taken immediately  
- `2` - KERN_CRIT: Critical conditions
- `3` - KERN_ERR: Error conditions
- `4` - KERN_WARNING: Warning conditions
- `5` - KERN_NOTICE: Normal but significant condition
- `6` - KERN_INFO: Informational
- `7` - KERN_DEBUG: Debug-level messages

## Data Structure

The collector streams individual `*performance.KernelMessage` objects through a channel in continuous mode.

```go
type KernelMessage struct {
    Timestamp    time.Time // Absolute time when message was generated
    Facility     uint8     // Syslog facility (priority >> 3)
    Severity     uint8     // Message severity level (0-7)
    SequenceNum  uint64    // Kernel sequence number
    Message      string    // Raw kernel message text
    Subsystem    string    // Parsed kernel subsystem
    Device       string    // Parsed device identifier
}
```

**Source**: [`pkg/performance/collectors/kernel.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/kernel.go)

## Configuration

### Basic Usage

```go
config := performance.CollectionConfig{
    HostProcPath: "/proc",
    HostDevPath:  "/dev",
}
collector, err := collectors.NewKernelCollector(logger, config)

// Start continuous collection
ctx := context.Background()
messageChan, err := collector.StartContinuous(ctx)
if err != nil {
    return err
}

// Process messages
for msg := range messageChan {
    // All historical messages are emitted first
    // Then new messages arrive in real-time
    processKernelMessage(msg)
}
```

### Container Configuration

When running in containers, mount the host's `/dev` directory:

```yaml
volumes:
  - name: dev
    hostPath:
      path: /dev
      type: Directory
volumeMounts:
  - name: dev
    mountPath: /host/dev
    readOnly: true
```

## Platform Considerations

### Linux Kernel Requirements

- **Minimum Version**: Linux 3.5.0 (when `/dev/kmsg` was introduced)
- **Capabilities**: Requires `CAP_SYSLOG` or root privileges
- **File Access**: Read access to `/dev/kmsg` and `/proc/stat`

### Container Considerations

1. **Device Access**: Must mount host's `/dev` directory
2. **Privileges**: Container needs appropriate capabilities or run as root
3. **Security**: Consider using `CAP_SYSLOG` instead of full root access
4. **Namespace**: Messages from host kernel, not container-specific

### Message Format

The collector parses the standard `/dev/kmsg` format:

```
<priority>,<sequence>,<timestamp>,<flags>;<message>
```

Example:

```
6,1234,5678901234,-;usb 1-1: new high-speed USB device number 2 using xhci_hcd
```

## Common Issues

### Permission Denied

**Problem**: Cannot read `/dev/kmsg`

```
failed to open /dev/kmsg: permission denied
```

**Solution**:

- Ensure container has `CAP_SYSLOG` capability
- Or run with appropriate privileges
- Check SELinux/AppArmor policies

### Missing Messages

**Problem**: Kernel ring buffer overrun

```
Kernel ring buffer overrun, some messages lost
```

**Solution**:

- Increase kernel log buffer size (`log_buf_len` kernel parameter)
- Collect messages more frequently
- Filter less important messages at kernel level

### No Messages Available

**Problem**: Empty results in containers
**Solution**:

- Verify `/dev/kmsg` is properly mounted from host
- Check if kernel logging is enabled
- Ensure messages aren't being consumed by other readers

## Examples

### Sample Output

```json
{
  "Timestamp": "2024-01-15T10:30:45.123456Z",
  "Facility": 0,
  "Severity": 6,
  "SequenceNum": 12345,
  "Message": "usb 1-1: new high-speed USB device number 2 using xhci_hcd",
  "Subsystem": "usb",
  "Device": "1-1"
}
```

### Continuous Collection with Filtering

```go
// Start streaming kernel messages
messageChan, err := collector.StartContinuous(ctx)
if err != nil {
    return err
}

// Process messages with filtering
for msg := range messageChan {
    // Filter by severity
    if msg.Severity <= 3 { // ERR and above
        handleError(msg)
    }

    // Filter by subsystem
    if msg.Subsystem == "usb" {
        handleUSBEvent(msg)
    }
}
```

### Startup Behavior Example

```go
// On startup, the collector will emit ALL available messages
// This provides complete historical context
messageChan, _ := collector.StartContinuous(ctx)

historyComplete := false
for msg := range messageChan {
    if !historyComplete {
        // Initial burst contains all available kernel messages
        // Could be hundreds or thousands depending on system uptime
        log.Info("Historical message", "seq", msg.SequenceNum)

        // Detection of history completion is application-specific
        // Could track sequence numbers or use timing heuristics
    } else {
        // After initial burst, only new messages arrive
        log.Info("Real-time message", "seq", msg.SequenceNum)
    }
}
```

## Performance Impact

| Metric | Value |
|--------|-------|
| **Collection Time** | < 10ms for initial burst |
| **Memory Usage** | ~100KB + message buffer |
| **CPU Overhead** | < 0.1% continuous |

### Resource Usage

- **CPU**: Minimal - only active when reading messages
- **Memory**:
  - Initial burst: Depends on available kernel messages (can be MB if system has high uptime)
  - Runtime: Channel buffer (100 messages)
- **I/O**: Direct kernel interface, no disk I/O

### Optimization Tips

1. **Startup Burst**: Be prepared to handle potentially thousands of messages on startup
2. **Filtering**: Apply application-level filtering to reduce processing overhead
3. **Kernel Filtering**: Consider kernel-level filtering with `printk` levels
4. **Buffer Management**: Process messages promptly to avoid channel blocking

### Benchmarks

- Initial message burst: ~10ms for 1000 messages
- Message parsing: ~10μs per message
- Continuous mode overhead: <0.1% CPU
- Memory per message: ~200-500 bytes typical

## Integration with Consumers

The Kernel Collector emits `MetricEvent` messages containing `KernelMessage` data to the metrics router. These events can be consumed by various downstream components for monitoring, alerting, or analysis.

For details on how the OpenTelemetry consumer processes kernel messages (including dual export as both metrics and logs), see [OpenTelemetry Integration](OpenTelemetry-Integration).

## Related Collectors

- [Load Collector](Load-Collector) - System load averages
- [CPU Collector](CPU-Collector) - CPU usage statistics  
- [Memory Collector](Memory-Collector) - Memory usage and pressure
- [Disk Collector](Disk-Collector) - Disk I/O and errors
- [Network Collector](Network-Collector) - Network interface statistics

## References

- [Linux Kernel Documentation - /dev/kmsg](https://www.kernel.org/doc/Documentation/ABI/testing/dev-kmsg)
- [Kernel Log Levels](https://www.kernel.org/doc/html/latest/core-api/printk-basics.html)
- [Syslog Protocol (RFC 3164)](https://tools.ietf.org/html/rfc3164)
- [Linux Capabilities](https://man7.org/linux/man-pages/man7/capabilities.7.html)
