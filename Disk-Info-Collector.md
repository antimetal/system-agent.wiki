# Disk Info Collector

## Overview

The Disk Info Collector is a hardware information collector that gathers static disk configuration data from Linux systems. It reads block device information from the `/sys/block/` sysfs filesystem to provide comprehensive details about physical disks, their properties, and partition layouts. This collector runs once at startup (using `OnceContinuousCollector`) since disk hardware configuration typically doesn't change during runtime.

### Why It's Important

- **Capacity Planning**: Understanding disk sizes and types helps with storage capacity planning
- **Performance Optimization**: Identifying disk types (SSD vs HDD) and queue configurations aids in I/O performance tuning
- **Hardware Inventory**: Provides complete disk hardware inventory for infrastructure management
- **Partition Analysis**: Shows disk utilization and partition layouts for storage optimization
- **Troubleshooting**: Helps diagnose storage-related issues by providing detailed hardware information

## Technical Details

| Property | Value |
|----------|-------|
| **MetricType** | `MetricTypeDiskInfo` ("disk_info") |
| **Collection Mode** | One-shot (runs once at startup) |
| **Data Sources** | `/sys/block/` |
| **Return Type** | `[]*performance.DiskInfo` |

### Capabilities

```
SupportsOneShot:    true
SupportsContinuous: false  (runs once at startup)
RequiresRoot:       false
RequiresEBPF:       false
MinKernelVersion:   2.6.0
```

### Data Sources

The collector reads from various sysfs files under `/sys/block/[device]/`:

| File Path | Description |
|-----------|-------------|
| `/sys/block/[device]/device/model` | Device model name (SCSI/ATA) |
| `/sys/block/[device]/device/vendor` | Device vendor/manufacturer |
| `/sys/block/[device]/size` | Device size in 512-byte sectors |
| `/sys/block/[device]/queue/logical_block_size` | Logical block size (filesystem view) |
| `/sys/block/[device]/queue/physical_block_size` | Physical block size (hardware) |
| `/sys/block/[device]/queue/rotational` | "1" for HDD, "0" for SSD/NVMe |
| `/sys/block/[device]/queue/nr_requests` | I/O queue depth |
| `/sys/block/[device]/queue/scheduler` | Active I/O scheduler |
| `/sys/block/[device]/[partition]/size` | Partition size in sectors |
| `/sys/block/[device]/[partition]/start` | Partition starting sector |

## Collected Metrics

### DiskInfo Structure

| Field | Type | Description | Source |
|-------|------|-------------|--------|
| `Device` | string | Block device name (e.g., sda, nvme0n1) | Directory name in `/sys/block/` |
| `Model` | string | Device model string | `/sys/block/[device]/device/model` |
| `Vendor` | string | Vendor/manufacturer name | `/sys/block/[device]/device/vendor` |
| `SizeBytes` | uint64 | Total disk size in bytes | `/sys/block/[device]/size` × 512 |
| `BlockSize` | uint32 | Logical block size in bytes | `/sys/block/[device]/queue/logical_block_size` |
| `PhysicalBlockSize` | uint32 | Physical block size in bytes | `/sys/block/[device]/queue/physical_block_size` |
| `Rotational` | bool | True for HDD, false for SSD/NVMe | `/sys/block/[device]/queue/rotational` |
| `QueueDepth` | uint32 | Maximum I/O requests in queue | `/sys/block/[device]/queue/nr_requests` |
| `Scheduler` | string | Active I/O scheduler (cfq, noop, etc.) | `/sys/block/[device]/queue/scheduler` |
| `Partitions` | []PartitionInfo | List of disk partitions | Subdirectories matching device name |

### PartitionInfo Structure

| Field | Type | Description | Source |
|-------|------|-------------|--------|
| `Name` | string | Partition name (e.g., sda1, nvme0n1p1) | Directory name |
| `SizeBytes` | uint64 | Partition size in bytes | `/sys/block/[device]/[partition]/size` × 512 |
| `StartSector` | uint64 | Starting sector offset | `/sys/block/[device]/[partition]/start` |

## Data Structure

The collector implementation can be found at:

- **Source**: [`pkg/performance/collectors/disk_info.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/disk_info.go)
- **Tests**: [`pkg/performance/collectors/disk_info_test.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/disk_info_test.go)
- **Types**: [`pkg/performance/types.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go) (search for `DiskInfo`)

## API Changes

### Pointer Type Migration (v2.0.0+)

Starting with version 2.0.0, the Disk Info Collector returns a slice of pointers (`[]*DiskInfo`) instead of values (`[]DiskInfo`) for improved performance and consistency:

<!-- Source: https://github.com/antimetal/system-agent/blob/b85ec0e5c79d38f780b00dc24cff787acd16c390/pkg/performance/collectors/disk_info.go -->

**Benefits:**

- **Zero-copy data sharing**: Avoids copying structs when processing collected data
- **Memory efficiency**: Eliminates copying of DiskInfo structs
- **API consistency**: Aligns with other collectors using pointer types
- **Type safety**: Consistent pointer types throughout the collection interface

**Migration example:**

```go
// Old (pre-v2.0.0)
info, err := collector.Collect(ctx)
if err != nil {
    return err
}
for _, disk := range info.([]DiskInfo) {
    processDiskInfo(disk)  // Value type
}

// New (v2.0.0+)
info, err := collector.Collect(ctx)
if err != nil {
    return err
}
for _, disk := range info.([]*DiskInfo) {
    processDiskInfo(disk)  // Pointer type
}
```

## Configuration

The collector is configured through the standard `CollectionConfig`:

```go
config := performance.CollectionConfig{
    HostSysPath: "/sys",  // Path to sysfs mount (required)
}

collector, err := collectors.NewDiskInfoCollector(logger, config)
```

### Container Configuration

When running in a container, ensure the host's sysfs is properly mounted:

```yaml
volumes:
  - /sys:/host/sys:ro
env:
  - HOST_SYS=/host/sys
```

## Platform Considerations

### Linux Kernel Requirements

- **Minimum Kernel**: 2.6.0 (when sysfs was introduced)
- **Sysfs Requirement**: Requires `/sys/block/` to be available
- **Block Device Subsystem**: Standard Linux block device drivers

### Device Filtering

The collector automatically filters out:

- **Loop devices** (`loop0`, `loop1`, etc.) - Virtual devices backed by files
- **RAM devices** (`ram0`, `ram1`, etc.) - RAM-backed block devices
- **Partitions** - Only collects whole disk information, partitions are nested under their parent disk

### Special Cases

- **Software RAID**: Devices like `md0` are included despite ending with a number
- **NVMe Naming**: Handles NVMe partition naming (e.g., `nvme0n1p1`)
- **Missing Files**: Gracefully handles missing sysfs files (common for NVMe devices)

## Common Issues

### 1. Missing Device Information

**Problem**: Model/vendor information missing for NVMe devices
**Solution**: NVMe devices have different sysfs layout; missing fields are expected

### 2. Permission Denied

**Problem**: Cannot read `/sys/block/` directory
**Solution**: Ensure container has proper volume mounts and read permissions

### 3. No Disks Found

**Problem**: Collector returns empty list
**Causes**:

- Running on non-Linux system
- `/sys` not properly mounted in container
- All devices filtered out (only loop/ram devices present)

### 4. Incorrect Size Calculation

**Problem**: Disk sizes appear wrong
**Note**: Sizes are always reported in 512-byte sectors regardless of actual block size

## Examples

### Sample Output

```json
[
  {
    "Device": "sda",
    "Model": "Samsung SSD 860",
    "Vendor": "ATA",
    "SizeBytes": 1000204886016,
    "BlockSize": 512,
    "PhysicalBlockSize": 4096,
    "Rotational": false,
    "QueueDepth": 256,
    "Scheduler": "cfq",
    "Partitions": [
      {
        "Name": "sda1",
        "SizeBytes": 104857600,
        "StartSector": 2048
      },
      {
        "Name": "sda2",
        "SizeBytes": 1000099782656,
        "StartSector": 206848
      }
    ]
  },
  {
    "Device": "nvme0n1",
    "Model": "Samsung SSD 970 EVO Plus 1TB",
    "Vendor": "",
    "SizeBytes": 1000204886016,
    "BlockSize": 512,
    "PhysicalBlockSize": 512,
    "Rotational": false,
    "QueueDepth": 1023,
    "Scheduler": "none",
    "Partitions": [
      {
        "Name": "nvme0n1p1",
        "SizeBytes": 536870912,
        "StartSector": 2048
      }
    ]
  }
]
```


### Identifying Disk Types

```go
// Check if disk is SSD
if !diskInfo.Rotational {
    // This is an SSD or NVMe device
}

// Check for NVMe devices
if strings.HasPrefix(diskInfo.Device, "nvme") {
    // This is an NVMe device
}

// Check for advanced format drives
if diskInfo.PhysicalBlockSize == 4096 {
    // This is an Advanced Format (4K sector) drive
}
```

## Performance Impact

The Disk Info Collector has minimal performance impact as it runs only once at startup:

- **CPU Usage**: Negligible (one-time collection)
- **Memory Usage**: O(n) where n is number of disks and partitions
- **I/O Operations**: Small reads from sysfs virtual filesystem
- **Execution Time**: < 5ms typically (scales with disk count)
- **Frequency**: Once at startup only

## Related Collectors

- **[Disk Collector](Disk-Collector)** - Runtime disk I/O statistics (continuous)
- **[CPU Info Collector](CPU-Info-Collector)** - CPU hardware information
- **[Memory Info Collector](Memory-Info-Collector)** - Memory hardware configuration
- **[Network Info Collector](Network-Info-Collector)** - Network interface hardware
- **[NUMA Memory Collector](NUMA-Collector)** - NUMA topology and performance

## References

- [Linux Kernel sysfs-block Documentation](https://www.kernel.org/doc/Documentation/ABI/testing/sysfs-block)
- [Linux Block Layer Documentation](https://www.kernel.org/doc/html/latest/block/index.html)
- [I/O Schedulers Documentation](https://www.kernel.org/doc/html/latest/block/bfq-iosched.html)
- [Linux Device Naming](https://www.kernel.org/doc/html/latest/admin-guide/devices.html)
