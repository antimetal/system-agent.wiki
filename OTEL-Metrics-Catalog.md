# OpenTelemetry Metrics Catalog

Complete reference of all OpenTelemetry metrics exported by the Antimetal Agent, including metric names, types, units, tags, and Datadog query examples.

## Overview

The Antimetal Agent exports performance metrics via OpenTelemetry (OTEL) to observability platforms like Datadog. This catalog documents all available metrics, their semantics, and how to query them.

### Standard Attributes (All Metrics)

Every metric includes these attributes for filtering and aggregation:

| Attribute | Description | Example |
|-----------|-------------|---------|
| `host.name` | Node name where metric was collected | `node-1`, `ip-10-0-1-42` |
| `k8s.cluster.name` | Kubernetes cluster name | `prod-cluster`, `staging` |
| `service.instance.id` | Service instance identifier | `performance-collector` |
| `service.version` | Agent version | `1.0.0` |
| `telemetry.distro.name` | Always `antimetal-agent` | Used to filter for our metrics |

## Metric Categories

### System Load Metrics

Source: `LoadStats` from `/proc/loadavg` and `/proc/stat`

#### system.cpu.load_average.1m

- **Type:** Gauge (Float64)
- **Unit:** `1` (dimensionless)
- **Description:** System load average over 1 minute
- **Datadog Query:** `avg:system.cpu.load_average.1m{host.name:my-node}`

#### system.cpu.load_average.5m

- **Type:** Gauge (Float64)
- **Unit:** `1`
- **Description:** System load average over 5 minutes
- **Datadog Query:** `avg:system.cpu.load_average.5m{k8s.cluster.name:prod}`

#### system.cpu.load_average.15m

- **Type:** Gauge (Float64)
- **Unit:** `1`
- **Description:** System load average over 15 minutes
- **Datadog Query:** `avg:system.cpu.load_average.15m{*}`

#### system.processes.count

- **Type:** Gauge (Int64)
- **Unit:** `1`
- **Attributes:** `state` (`running`)
- **Description:** Number of processes by state
- **Datadog Query:** `avg:system.processes.count{state:running,host.name:my-node}`

#### system.uptime

- **Type:** Gauge (Float64)
- **Unit:** `s` (seconds)
- **Description:** System uptime in seconds
- **Datadog Query:** `avg:system.uptime{host.name:my-node}`

### Memory Metrics

Source: `MemoryStats` from `/proc/meminfo` and `/proc/vmstat`

**Note:** Most memory metrics are gauges (instantaneous values). Only swap I/O uses delta calculations for proper counter semantics.

#### system.memory.usage

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:** `state` - Memory state
  - `free` - Free memory
  - `used` - Used memory (MemTotal - MemAvailable)
  - `available` - Available memory for new applications
  - `buffers` - Buffer cache
  - `cached` - Page cache
- **Description:** Memory usage by state (instantaneous value)
- **Source:** `MemoryStats.MemFree`, `MemTotal`, `MemAvailable`, `Buffers`, `Cached`
- **Datadog Queries:**

  ```
  # Used memory
  avg:system.memory.usage{state:used,host.name:my-node}

  # Available memory percentage
  (avg:system.memory.usage{state:available} /
   (avg:system.memory.usage{state:available} + avg:system.memory.usage{state:used})) * 100

  # Memory pressure indicator
  avg:system.memory.usage{state:used} /
  (avg:system.memory.usage{state:used} + avg:system.memory.usage{state:available})
  ```

#### system.memory.swap_usage

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:** `state` (`free`, `used`)
- **Description:** Swap space usage (instantaneous value)
- **Source:** `MemoryStats.SwapFree`, `SwapTotal`
- **Datadog Query:**

  ```
  # Swap usage
  avg:system.memory.swap_usage{state:used}

  # Swap usage percentage
  avg:system.memory.swap_usage{state:used} /
  (avg:system.memory.swap_usage{state:used} + avg:system.memory.swap_usage{state:free}) * 100
  ```

#### system.memory.swap.cached

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory that was swapped out and is now back in RAM (instantaneous value)
- **Source:** `MemoryStats.SwapCached`
- **Datadog Query:**

  ```
  # Swap cached memory
  avg:system.memory.swap.cached{*}
  ```

**Note:** High values indicate pages were swapped out but brought back into RAM (thrashing indicator).

#### system.memory.swap.io

- **Type:** Counter (Int64)
- **Unit:** `1` (pages)
- **Attributes:** `direction` (`in`, `out`)
- **Description:** Pages swapped in/out (delta since last collection)
- **Source:** `MemoryStats.Delta.SwapIn`, `Delta.SwapOut` from `/proc/vmstat`
- **Datadog Queries:**

  ```
  # Swap in rate (pages/sec)
  rate(system.memory.swap.io{direction:in})

  # Swap out rate (pages/sec)
  rate(system.memory.swap.io{direction:out})

  # Total swap activity
  rate(system.memory.swap.io{*})
  ```

**Note:** Non-zero values indicate active swapping. Sustained swapping degrades performance significantly.

#### system.memory.active

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory used recently (instantaneous value)
- **Source:** `MemoryStats.Active`
- **Datadog Query:**

  ```
  # Active memory
  avg:system.memory.active{*}
  ```

#### system.memory.inactive

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory not used recently (instantaneous value)
- **Source:** `MemoryStats.Inactive`
- **Datadog Query:**

  ```
  # Inactive memory
  avg:system.memory.inactive{*}

  # Active/Inactive ratio
  avg:system.memory.active{*} / avg:system.memory.inactive{*}
  ```

**Note:** Inactive memory is a candidate for reclamation if system needs more memory.

#### system.memory.dirty

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory waiting to be written back to disk (instantaneous value)
- **Source:** `MemoryStats.Dirty`
- **Datadog Query:**

  ```
  # Dirty pages
  avg:system.memory.dirty{*}
  ```

**Note:** High values may indicate I/O bottleneck or large pending writes.

#### system.memory.writeback

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory actively being written back to disk (instantaneous value)
- **Source:** `MemoryStats.Writeback`
- **Datadog Query:**

  ```
  # Writeback activity
  avg:system.memory.writeback{*}
  ```

#### system.memory.anon_pages

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Non-file backed pages mapped into userspace (instantaneous value)
- **Source:** `MemoryStats.AnonPages`
- **Datadog Query:**

  ```
  # Anonymous pages
  avg:system.memory.anon_pages{*}
  ```

**Note:** Includes heap, stack, and anonymous mmaps. Cannot be freed without swapping.

#### system.memory.mapped

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Files mapped into memory (instantaneous value)
- **Source:** `MemoryStats.Mapped`
- **Datadog Query:**

  ```
  # Mapped files
  avg:system.memory.mapped{*}
  ```

#### system.memory.shmem

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Shared memory (instantaneous value)
- **Source:** `MemoryStats.Shmem`
- **Datadog Query:**

  ```
  # Shared memory
  avg:system.memory.shmem{*}
  ```

**Note:** Includes tmpfs, shared anonymous mappings, and System V shared memory.

#### system.memory.slab

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:** `type` (`reclaimable`, `unreclaimable`)
- **Description:** Kernel slab allocator memory by type (instantaneous value)
- **Source:** `MemoryStats.SReclaimable`, `SUnreclaim`
- **Datadog Queries:**

  ```
  # Reclaimable slab
  avg:system.memory.slab{type:reclaimable}

  # Unreclaimable slab
  avg:system.memory.slab{type:unreclaimable}

  # Total slab memory
  avg:system.memory.slab{*}
  ```

**Note:** Reclaimable slab can be freed under memory pressure. Unreclaimable cannot.

#### system.memory.kernel_stack

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory used by kernel stacks (instantaneous value)
- **Source:** `MemoryStats.KernelStack`
- **Datadog Query:**

  ```
  # Kernel stack memory
  avg:system.memory.kernel_stack{*}
  ```

#### system.memory.page_tables

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Memory used by page tables (instantaneous value)
- **Source:** `MemoryStats.PageTables`
- **Datadog Query:**

  ```
  # Page table memory
  avg:system.memory.page_tables{*}
  ```

**Note:** High values indicate many mappings or large virtual address space usage.

#### system.memory.commit

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:** `type` (`limit`, `committed_as`)
- **Description:** Memory commit statistics by type (instantaneous value)
- **Source:** `MemoryStats.CommitLimit`, `CommittedAS`
- **Datadog Queries:**

  ```
  # Commit limit
  avg:system.memory.commit{type:limit}

  # Actually committed
  avg:system.memory.commit{type:committed_as}

  # Overcommit ratio
  avg:system.memory.commit{type:committed_as} / avg:system.memory.commit{type:limit}
  ```

**Note:** CommittedAS > CommitLimit indicates memory overcommit.

#### system.memory.vmalloc

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:** `type` (`total`, `used`)
- **Description:** Virtual memory allocator statistics by type (instantaneous value)
- **Source:** `MemoryStats.VmallocTotal`, `VmallocUsed`
- **Datadog Queries:**

  ```
  # Vmalloc total space
  avg:system.memory.vmalloc{type:total}

  # Vmalloc used space
  avg:system.memory.vmalloc{type:used}

  # Vmalloc utilization
  avg:system.memory.vmalloc{type:used} / avg:system.memory.vmalloc{type:total}
  ```

#### system.memory.huge_pages

- **Type:** Gauge (Int64)
- **Unit:** `1` (count)
- **Attributes:** `state` (`total`, `free`, `reserved`, `surplus`)
- **Description:** HugePages by state (instantaneous value)
- **Source:** `MemoryStats.HugePages_Total`, `HugePages_Free`, `HugePages_Rsvd`, `HugePages_Surp`
- **Datadog Queries:**

  ```
  # Total hugepages
  avg:system.memory.huge_pages{state:total}

  # Free hugepages
  avg:system.memory.huge_pages{state:free}

  # Hugepages utilization
  (avg:system.memory.huge_pages{state:total} - avg:system.memory.huge_pages{state:free}) /
   avg:system.memory.huge_pages{state:total}
  ```

**Note:** Only exported if HugePages_Total > 0.

#### system.memory.huge_pages.bytes

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Description:** Total memory consumed by huge pages (instantaneous value)
- **Source:** `MemoryStats.Hugetlb`
- **Datadog Query:**

  ```
  # HugeTLB memory
  avg:system.memory.huge_pages.bytes{*}
  ```

**Note:** Only exported if HugePages_Total > 0. Includes all hugepage sizes.

### CPU Metrics

Source: `CPUStats` from `/proc/stat`

#### system.cpu.utilization

- **Type:** Gauge (Float64)
- **Unit:** `1` (ratio 0.0-1.0, not percentage)
- **Attributes:**
  - `cpu` - CPU index as string (`"0"`, `"1"`, `"2"`, etc.)
  - `state` - CPU state:
    - `user` - Time in user mode
    - `system` - Time in kernel mode
    - `idle` - Idle time
    - `iowait` - Time waiting for I/O
    - `steal` - Time stolen in virtualized environment
- **Description:** CPU time distribution as fraction of total CPU time
- **Datadog Queries:**

  ```
  # CPU 0 user utilization as percentage
  avg:system.cpu.utilization{cpu:0,state:user} * 100

  # I/O wait across all CPUs
  avg:system.cpu.utilization{state:iowait,host.name:my-node} by {cpu}

  # Total busy time (100 - idle%)
  (1 - avg:system.cpu.utilization{state:idle}) * 100
  ```

**Note:** Values are fractions (0.0-1.0), multiply by 100 for percentages.

### Disk I/O Metrics

Source: `DiskStats` from `/proc/diskstats`

**Delta Calculation:** This collector uses delta calculations by default. Counters receive increments between collections, not cumulative values. See [Delta Calculation Requirements](#delta-calculation-requirements) for details.

#### system.disk.operations

- **Type:** Counter (Int64)
- **Unit:** `1` (operations)
- **Attributes:**
  - `device` - Disk device name (`sda`, `nvme0n1`, etc.)
  - `direction` - I/O direction (`read`, `write`)
- **Description:** Completed disk I/O operations (delta since last collection)
- **Source:** `DiskStats.Delta.ReadsCompleted`, `DiskStats.Delta.WritesCompleted`
- **Datadog Queries:**

  ```
  # Read IOPS on sda
  rate(system.disk.operations{device:sda,direction:read})

  # Write IOPS across all disks
  rate(system.disk.operations{direction:write}) by {device}

  # Total IOPS
  rate(system.disk.operations{*})
  ```

**Note:** Use `rate()` function to convert deltas to operations per second.

#### system.disk.operations.merged

- **Type:** Counter (Int64)
- **Unit:** `1` (operations)
- **Attributes:**
  - `device` - Disk device name
  - `direction` - I/O direction (`read`, `write`)
- **Description:** Disk I/O operations merged before queuing (delta since last collection)
- **Source:** `DiskStats.Delta.ReadsMerged`, `DiskStats.Delta.WritesMerged`
- **Datadog Queries:**

  ```
  # Merge efficiency ratio (merged ops / total ops)
  rate(system.disk.operations.merged{device:sda,direction:read}) /
  rate(system.disk.operations{device:sda,direction:read})

  # Merged operations per second
  rate(system.disk.operations.merged{*}) by {device,direction}
  ```

**Note:** High merge ratios indicate sequential I/O patterns and effective I/O scheduler optimization.

#### system.disk.io

- **Type:** Counter (Int64)
- **Unit:** `By` (bytes)
- **Attributes:**
  - `device` - Disk device name
  - `direction` - I/O direction (`read`, `write`)
- **Description:** Disk I/O bytes transferred (delta since last collection, sectors × 512)
- **Source:** `DiskStats.Delta.SectorsRead * 512`, `DiskStats.Delta.SectorsWritten * 512`
- **Datadog Queries:**

  ```
  # Read throughput in bytes/sec
  rate(system.disk.io{device:sda,direction:read})

  # Write throughput in MB/sec
  rate(system.disk.io{device:nvme0n1,direction:write}) / 1024 / 1024

  # Total disk throughput
  rate(system.disk.io{*}) by {device,direction}
  ```

#### system.disk.io.time

- **Type:** Counter (Int64)
- **Unit:** `ms` (milliseconds)
- **Attributes:**
  - `device` - Disk device name
  - `direction` - I/O direction (`read`, `write`)
- **Description:** Time spent on disk I/O operations (delta since last collection)
- **Source:** `DiskStats.Delta.ReadTime`, `DiskStats.Delta.WriteTime`
- **Datadog Queries:**

  ```
  # Average read latency (ms per operation)
  rate(system.disk.io.time{device:sda,direction:read}) /
  rate(system.disk.operations{device:sda,direction:read})

  # Average write latency
  rate(system.disk.io.time{device:nvme0n1,direction:write}) /
  rate(system.disk.operations{device:nvme0n1,direction:write})

  # Total I/O time per second (utilization indicator)
  rate(system.disk.io.time{*}) by {device,direction}
  ```

**Note:** Average latency calculation is `time / operations`. Values >> 10ms may indicate I/O bottlenecks.

#### system.disk.io.in_progress

- **Type:** Gauge (Int64)
- **Unit:** `1` (operations)
- **Attributes:**
  - `device` - Disk device name
- **Description:** I/O operations currently in progress (instantaneous value)
- **Source:** `DiskStats.IOsInProgress`
- **Datadog Queries:**

  ```
  # Current queue depth
  avg:system.disk.io.in_progress{device:sda}

  # Maximum queue depth over time
  max:system.disk.io.in_progress{device:sda}

  # Average queue depth across all disks
  avg:system.disk.io.in_progress{*} by {device}
  ```

**Note:** High values indicate disk saturation. This is a gauge (not a counter), representing the current queue depth.

#### system.disk.io.active_time

- **Type:** Counter (Int64)
- **Unit:** `ms` (milliseconds)
- **Attributes:**
  - `device` - Disk device name
- **Description:** Time disk was active doing I/O (delta since last collection)
- **Source:** `DiskStats.Delta.IOTime`
- **Datadog Queries:**

  ```
  # Disk utilization percentage (active time / collection interval)
  rate(system.disk.io.active_time{device:sda}) / 10  # Assuming 10s collection interval

  # Busy devices
  rate(system.disk.io.active_time{*}) by {device}
  ```

**Note:** IOTime is incremented when any I/O is in progress. Divide by collection interval (ms) to get utilization ratio.

#### system.disk.io.weighted_time

- **Type:** Counter (Int64)
- **Unit:** `ms` (milliseconds)
- **Attributes:**
  - `device` - Disk device name
- **Description:** Weighted time spent on disk I/O (delta since last collection)
- **Source:** `DiskStats.Delta.WeightedIOTime`
- **Datadog Queries:**

  ```
  # Average weighted queue depth
  rate(system.disk.io.weighted_time{device:sda}) /
  rate(system.disk.io.active_time{device:sda})

  # Devices with highest weighted I/O time
  rate(system.disk.io.weighted_time{*}) by {device}
  ```

**Note:** WeightedIOTime accumulates based on queue depth. Higher values indicate deeper I/O queues and potential saturation.

### Network Metrics

Source: `NetworkStats` from `/proc/net/dev` and `/sys/class/net/[interface]/`

**Delta Calculation:** This collector uses delta calculations by default. Counters receive increments between collections, not cumulative values. See [Delta Calculation Requirements](#delta-calculation-requirements) for details.

#### system.network.io

- **Type:** Counter (Int64)
- **Unit:** `By` (bytes)
- **Attributes:**
  - `device` - Network interface name (`eth0`, `ens5`, etc.)
  - `direction` - Traffic direction (`receive`, `transmit`)
- **Description:** Network bytes transferred (delta since last collection)
- **Source:** `NetworkStats.Delta.RxBytes`, `NetworkStats.Delta.TxBytes`
- **Datadog Queries:**

  ```
  # Receive bandwidth on eth0 in Mbps
  rate(system.network.io{device:eth0,direction:receive}) * 8 / 1000000

  # Transmit bandwidth across all interfaces
  rate(system.network.io{direction:transmit}) by {device}

  # Total network traffic
  rate(system.network.io{*})
  ```

**Note:** Use `rate()` to convert deltas to bytes per second, then multiply by 8 and divide by 1,000,000 for Mbps.

#### system.network.packets

- **Type:** Counter (Int64)
- **Unit:** `1` (packets)
- **Attributes:**
  - `device` - Network interface
  - `direction` - Direction (`receive`, `transmit`)
- **Description:** Network packets transferred (delta since last collection)
- **Source:** `NetworkStats.Delta.RxPackets`, `NetworkStats.Delta.TxPackets`
- **Datadog Queries:**

  ```
  # Packets per second on eth0
  rate(system.network.packets{device:eth0,direction:receive})

  # Packet rate by direction across all interfaces
  rate(system.network.packets{*}) by {direction}

  # Total packet rate
  rate(system.network.packets{*})
  ```

#### system.network.errors

- **Type:** Counter (Int64)
- **Unit:** `1` (errors)
- **Attributes:**
  - `device` - Network interface
  - `direction` - Direction (`receive`, `transmit`)
- **Description:** Network transmission errors (delta since last collection)
- **Source:** `NetworkStats.Delta.RxErrors`, `NetworkStats.Delta.TxErrors`
- **Datadog Queries:**

  ```
  # Error rate on eth0
  rate(system.network.errors{device:eth0,direction:receive})

  # Error percentage (errors / packets)
  rate(system.network.errors{device:eth0,direction:receive}) /
  rate(system.network.packets{device:eth0,direction:receive}) * 100

  # Total network error rate
  rate(system.network.errors{*})
  ```

**Note:** High error rates (>0.1%) may indicate hardware issues or network congestion.

#### system.network.dropped

- **Type:** Counter (Int64)
- **Unit:** `1` (packets)
- **Attributes:**
  - `device` - Network interface
  - `direction` - Direction (`receive`, `transmit`)
- **Description:** Network packets dropped by the kernel (delta since last collection)
- **Source:** `NetworkStats.Delta.RxDropped`, `NetworkStats.Delta.TxDropped`
- **Datadog Queries:**

  ```
  # Dropped packet rate
  rate(system.network.dropped{device:eth0,direction:receive})

  # Drop percentage (dropped / packets)
  rate(system.network.dropped{device:eth0,direction:receive}) /
  rate(system.network.packets{device:eth0,direction:receive}) * 100

  # Interfaces with highest drop rate
  rate(system.network.dropped{*}) by {device,direction}
  ```

**Note:** Drops indicate the kernel couldn't process packets fast enough. Common causes: buffer overflow, resource limits, or application not reading data quickly enough.

#### system.network.interface.speed

- **Type:** Gauge (Int64)
- **Unit:** `Mbit/s` (megabits per second)
- **Attributes:**
  - `device` - Network interface
- **Description:** Network interface link speed (instantaneous value)
- **Source:** `NetworkStats.Speed` from `/sys/class/net/[interface]/speed`
- **Datadog Queries:**

  ```
  # Current link speed
  avg:system.network.interface.speed{device:eth0}

  # Interfaces by speed
  avg:system.network.interface.speed{*} by {device}
  ```

**Note:** Value is 0 if link is down or speed detection not supported. This is a gauge (not a counter).

#### system.network.interface.up

- **Type:** Gauge (Int64)
- **Unit:** `1` (binary state)
- **Attributes:**
  - `device` - Network interface
- **Description:** Network interface operational state: 1 if up, 0 if down (instantaneous value)
- **Source:** `NetworkStats.OperState` from `/sys/class/net/[interface]/operstate`
- **Datadog Queries:**

  ```
  # Interface status
  avg:system.network.interface.up{device:eth0}

  # Count of down interfaces
  count_nonzero(avg:system.network.interface.up{*} < 0.5)

  # Alert on interface down
  avg:system.network.interface.up{device:eth0} < 0.5
  ```

**Note:** Binary gauge for easier alerting (0/1 instead of string states).

#### system.network.interface.carrier

- **Type:** Gauge (Int64)
- **Unit:** `1` (binary state)
- **Attributes:**
  - `device` - Network interface
- **Description:** Network interface carrier detection: 1 if carrier detected, 0 if not (instantaneous value)
- **Source:** `NetworkStats.LinkDetected` from `/sys/class/net/[interface]/carrier`
- **Datadog Queries:**

  ```
  # Carrier status
  avg:system.network.interface.carrier{device:eth0}

  # Interfaces without carrier
  count_nonzero(avg:system.network.interface.carrier{*} < 0.5)

  # Alert on carrier loss
  avg:system.network.interface.carrier{device:eth0} < 0.5
  ```

**Note:** Carrier detection indicates physical layer connectivity (cable connected, link negotiation successful).

### TCP Connection Metrics

Source: `TCPStats` from `/proc/net/tcp`, `/proc/net/tcp6`, `/proc/net/snmp`, `/proc/net/netstat`

#### system.network.connections

- **Type:** Gauge (Int64)
- **Unit:** `1` (connections)
- **Attributes:**
  - `protocol` - Always `tcp`
  - `state` - TCP connection state:
    - `ESTABLISHED` - Active established connections
    - `SYN_SENT` - Outbound connection attempts
    - `SYN_RECV` - Inbound connection attempts
    - `FIN_WAIT1`, `FIN_WAIT2` - Connection closing states
    - `TIME_WAIT` - Connections in time-wait (lingering)
    - `CLOSE` - Closed connections
    - `CLOSE_WAIT` - Passive close wait
    - `LAST_ACK` - Last ACK state
    - `LISTEN` - Listening sockets
    - `CLOSING` - Simultaneous close
- **Description:** Current TCP connection count by state
- **Datadog Queries:**

  ```
  # Active connections
  avg:system.network.connections{protocol:tcp,state:ESTABLISHED}

  # TIME_WAIT connections (potential socket exhaustion indicator)
  avg:system.network.connections{protocol:tcp,state:TIME_WAIT}

  # Listening sockets
  avg:system.network.connections{protocol:tcp,state:LISTEN}

  # Connection states overview
  avg:system.network.connections{protocol:tcp} by {state}
  ```

#### system.network.tcp.connection.opens

- **Type:** Counter (Int64)
- **Unit:** `1` (connections)
- **Attributes:** `type` - Connection direction:
  - `active` - Outbound connections initiated by this host
  - `passive` - Inbound connections accepted by this host
- **Description:** TCP connection openings by type (cumulative since boot)
- **Datadog Queries:**

  ```
  # Active connection establishment rate (outbound)
  rate(system.network.tcp.connection.opens{type:active,host.name:my-node})

  # Passive connection acceptance rate (inbound)
  rate(system.network.tcp.connection.opens{type:passive,k8s.cluster.name:prod})

  # Total connection establishment rate
  rate(system.network.tcp.connection.opens{*})

  # Compare active vs passive by host
  rate(system.network.tcp.connection.opens{*}) by {host.name,type}
  ```

**Operational insight:** Active opens reveal outbound connection patterns (detecting unexpected egress); passive opens show inbound traffic distribution (load balancing, service health).

#### system.network.tcp.connection.attempt_fails

- **Type:** Counter (Int64)
- **Unit:** `1` (connections)
- **Description:** Failed TCP connection attempts (cumulative since boot)
- **Datadog Queries:**

  ```
  # Connection failure rate
  rate(system.network.tcp.connection.attempt_fails{host.name:my-node})

  # High failure rate alert
  rate(system.network.tcp.connection.attempt_fails{*}) > 100
  ```

**Operational insight:** Spikes indicate network unreachability, firewall blocks, or service unavailability.

#### system.network.tcp.connection.estab_resets

- **Type:** Counter (Int64)
- **Unit:** `1` (resets)
- **Description:** TCP resets from established state (cumulative since boot)
- **Datadog Queries:**

  ```
  # Reset rate
  rate(system.network.tcp.connection.estab_resets{host.name:*})

  # Abnormal reset detection
  anomalies(rate(system.network.tcp.connection.estab_resets{*}), 'basic', 2)
  ```

**Operational insight:** High reset rates suggest application crashes, network issues, or aggressive connection timeouts.

#### system.network.tcp.connection.established

- **Type:** Gauge (Int64)
- **Unit:** `1` (connections)
- **Description:** Current number of established TCP connections (instantaneous)
- **Datadog Queries:**

  ```
  # Current established connections
  avg:system.network.tcp.connection.established{host.name:my-node}

  # Capacity planning - max established
  max:system.network.tcp.connection.established{k8s.cluster.name:prod}
  ```

**Note:** Different from `system.network.connections{state:ESTABLISHED}` - this is a dedicated gauge from `/proc/net/snmp` CurrEstab field.

#### system.network.tcp.segments

- **Type:** Counter (Int64)
- **Unit:** `1` (segments)
- **Attributes:** `direction` - Traffic direction:
  - `in` - Segments received
  - `out` - Segments sent
- **Description:** TCP segments transferred (cumulative since boot)
- **Datadog Queries:**

  ```
  # Inbound segment rate
  rate(system.network.tcp.segments{direction:in,host.name:my-node})

  # Outbound segment rate
  rate(system.network.tcp.segments{direction:out})

  # Total TCP traffic (segments/sec)
  rate(system.network.tcp.segments{*})
  ```

#### system.network.tcp.retrans_segs

- **Type:** Counter (Int64)
- **Unit:** `1` (segments)
- **Description:** TCP segments retransmitted (cumulative since boot)
- **Datadog Queries:**

  ```
  # Retransmission rate
  rate(system.network.tcp.retrans_segs{host.name:my-node})

  # Retransmission ratio (% of outbound segments)
  (rate(system.network.tcp.retrans_segs{*}) /
   rate(system.network.tcp.segments{direction:out})) * 100
  ```

**Operational insight:** Retransmission ratio > 1-2% suggests packet loss, congestion, or network path issues.

#### system.network.tcp.errors

- **Type:** Counter (Int64)
- **Unit:** `1` (errors)
- **Attributes:** `type` - Error type:
  - `in_errors` - Inbound segment errors
  - `out_resets` - Outbound RST segments sent
  - `checksum_errors` - Segments with checksum failures
- **Description:** TCP errors by type (cumulative since boot)
- **Datadog Queries:**

  ```
  # Inbound segment errors
  rate(system.network.tcp.errors{type:in_errors})

  # Checksum errors (possible hardware/network issues)
  rate(system.network.tcp.errors{type:checksum_errors})

  # All TCP errors
  rate(system.network.tcp.errors{*}) by {type}
  ```

**Operational insight:** Checksum errors may indicate faulty NICs, cables, or switches; RST errors suggest abrupt connection terminations.

#### system.network.tcp.syncookies

- **Type:** Counter (Int64)
- **Unit:** `1` (cookies)
- **Attributes:** `result` - SYN cookie result:
  - `sent` - SYN cookies sent (flood protection activated)
  - `received` - SYN cookies received and validated
  - `failed` - SYN cookies failed validation
- **Description:** SYN cookies for SYN flood protection (cumulative since boot)
- **Datadog Queries:**

  ```
  # SYN flood detection - cookies being sent
  rate(system.network.tcp.syncookies{result:sent})

  # SYN cookie success rate
  (rate(system.network.tcp.syncookies{result:received}) /
   rate(system.network.tcp.syncookies{result:sent})) * 100

  # Failed SYN cookie validation
  rate(system.network.tcp.syncookies{result:failed})
  ```

**Operational insight:** Non-zero `sent` rate indicates SYN flood attack or listen queue saturation; high `failed` rate suggests spoofed SYN packets.

#### system.network.tcp.listen_issues

- **Type:** Counter (Int64)
- **Unit:** `1` (events)
- **Attributes:** `type` - Issue type:
  - `overflows` - Listen queue overflows
  - `drops` - Connections dropped due to queue saturation
- **Description:** TCP listen queue issues (cumulative since boot)
- **Datadog Queries:**

  ```
  # Listen queue overflow rate
  rate(system.network.tcp.listen_issues{type:overflows})

  # Connection drops due to backlog
  rate(system.network.tcp.listen_issues{type:drops})

  # Alert on listen queue saturation
  rate(system.network.tcp.listen_issues{*}) > 10
  ```

**Operational insight:** Non-zero rates indicate `somaxconn` or application backlog too small; tune `net.core.somaxconn` and application listen backlog.

#### system.network.tcp.retrans_detail

- **Type:** Counter (Int64)
- **Unit:** `1` (retransmissions)
- **Attributes:** `type` - Retransmission type:
  - `lost` - Lost retransmissions (RTO-based)
  - `fast` - Fast retransmissions (3 duplicate ACKs)
  - `slow_start` - Slow start retransmissions
- **Description:** TCP retransmissions by recovery mechanism (cumulative since boot)
- **Datadog Queries:**

  ```
  # Fast retransmissions (typical recovery)
  rate(system.network.tcp.retrans_detail{type:fast})

  # Lost retransmissions (timeout-based, more severe)
  rate(system.network.tcp.retrans_detail{type:lost})

  # Retransmission breakdown
  rate(system.network.tcp.retrans_detail{*}) by {type}
  ```

**Operational insight:** High `fast` retrans is normal under congestion; high `lost` retrans indicates severe packet loss or latency spikes.

#### system.network.tcp.timeouts

- **Type:** Counter (Int64)
- **Unit:** `1` (timeouts)
- **Description:** TCP retransmission timeouts (cumulative since boot)
- **Datadog Queries:**

  ```
  # Timeout rate
  rate(system.network.tcp.timeouts{host.name:my-node})

  # High timeout alert
  rate(system.network.tcp.timeouts{*}) > 50
  ```

**Operational insight:** Timeouts indicate severe packet loss or very high latency; investigate network path quality.

### System Activity Metrics

Source: `SystemStats` from `/proc/stat`

#### system.interrupts

- **Type:** Counter (Int64)
- **Unit:** `1` (interrupts)
- **Description:** Total hardware interrupts serviced (cumulative since boot)
- **Datadog Query:**

  ```
  # Interrupts per second
  rate(system.interrupts{host.name:my-node})
  ```

#### system.context_switches

- **Type:** Counter (Int64)
- **Unit:** `1` (switches)
- **Description:** Total context switches (cumulative since boot)
- **Datadog Query:**

  ```
  # Context switches per second
  rate(system.context_switches{host.name:*})

  # Compare across hosts
  rate(system.context_switches{*}) by {host.name}
  ```

### Kernel Message Metrics

Source: `KernelMessage` from `/dev/kmsg`

#### system.kernel.messages

- **Type:** Counter (Int64)
- **Unit:** `1` (messages)
- **Attributes:** `severity` - Kernel log severity:
  - `severity_0` - Emergency (system unusable)
  - `severity_1` - Alert (immediate action required)
  - `severity_2` - Critical
  - `severity_3` - Error
  - `severity_4` - Warning
  - `severity_5` - Notice
  - `severity_6` - Info
  - `severity_7` - Debug
- **Description:** Kernel log message counts by severity
- **Datadog Queries:**

  ```
  # Error messages per second
  rate(system.kernel.messages{severity:severity_3})

  # Critical and above
  rate(system.kernel.messages{severity:severity_0})
  + rate(system.kernel.messages{severity:severity_1})
  + rate(system.kernel.messages{severity:severity_2})

  # All kernel messages by severity
  rate(system.kernel.messages{*}) by {severity}
  ```

**Note:** Kernel messages are also exported as OTEL logs for full message content.

### NUMA Metrics

Source: `NUMAStatistics` from `/sys/devices/system/node/`

**Delta Calculation:** This collector uses delta calculations for counter metrics. Counters receive increments between collections, not cumulative values. See [Delta Calculation Requirements](#delta-calculation-requirements) for details.

#### system.memory.numa.usage

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:**
  - `numa_node` - NUMA node ID as string (`"0"`, `"1"`, etc.)
  - `type` - Memory type (`free`, `used`)
- **Description:** NUMA node memory usage by type (instantaneous value)
- **Source:** `NUMANodeStatistics.MemFree`, `NUMANodeStatistics.MemUsed`
- **Datadog Queries:**

  ```
  # Free memory on NUMA node 0
  avg:system.memory.numa.usage{numa_node:0,type:free}

  # Used memory across all NUMA nodes
  avg:system.memory.numa.usage{type:used} by {numa_node}

  # NUMA memory imbalance detection (variance in free memory)
  stddev:system.memory.numa.usage{type:free}

  # Total NUMA memory usage
  sum:system.memory.numa.usage{type:used}
  ```

**Note:** Only exported when NUMA is enabled on the system. Each NUMA node has separate free and used memory values.

#### system.memory.numa.pages

- **Type:** Gauge (Int64)
- **Unit:** `By` (bytes)
- **Attributes:**
  - `numa_node` - NUMA node ID as string (`"0"`, `"1"`, etc.)
  - `type` - Page type (`file`, `anon`)
- **Description:** NUMA node memory pages by type (instantaneous value)
- **Source:** `NUMANodeStatistics.FilePages`, `NUMANodeStatistics.AnonPages`
- **Datadog Queries:**

  ```
  # File-backed pages on NUMA node 0
  avg:system.memory.numa.pages{numa_node:0,type:file}

  # Anonymous pages (heap, stack) across all nodes
  avg:system.memory.numa.pages{type:anon} by {numa_node}

  # File vs anon ratio per node
  avg:system.memory.numa.pages{type:file} /
  avg:system.memory.numa.pages{type:anon} by {numa_node}

  # Nodes with high anonymous memory usage
  top:system.memory.numa.pages{type:anon} by {numa_node}
  ```

**Note:** File pages are disk-backed (page cache), while anonymous pages are not backed by disk (application heap/stack).

#### system.memory.numa.events

- **Type:** Counter (Int64)
- **Unit:** `1` (pages)
- **Attributes:**
  - `numa_node` - NUMA node ID as string (`"0"`, `"1"`, etc.)
  - `type` - Event type:
    - `hit` - Memory allocation succeeded on target node
    - `miss` - Memory allocation failed on target node, allocated elsewhere
    - `foreign` - Memory allocated on this node for a different node's process
    - `interleave_hit` - Successful interleave allocation on this node
- **Description:** NUMA memory allocation events by type (delta since last collection)
- **Source:** `NUMANodeStatistics.Delta.NumaHit`, `Delta.NumaMiss`, `Delta.NumaForeign`, `Delta.InterleaveHit`
- **Datadog Queries:**

  ```
  # Allocation hit rate per node (successful allocations)
  rate(system.memory.numa.events{type:hit}) by {numa_node}

  # Allocation miss rate (memory pressure indicator)
  rate(system.memory.numa.events{type:miss}) by {numa_node}

  # Foreign allocations (cross-node allocations)
  rate(system.memory.numa.events{type:foreign}) by {numa_node}

  # Hit ratio (hit / (hit + miss))
  rate(system.memory.numa.events{type:hit}) /
  (rate(system.memory.numa.events{type:hit}) + rate(system.memory.numa.events{type:miss}))
  by {numa_node}

  # Nodes with high miss rates (allocation failures)
  rate(system.memory.numa.events{type:miss}) by {numa_node}
  ```

**Operational insight:** High miss rates indicate NUMA node memory pressure. Misses force allocations on remote nodes, degrading performance. Foreign allocations indicate cross-node memory access patterns.

#### system.memory.numa.locality

- **Type:** Counter (Int64)
- **Unit:** `1` (pages)
- **Attributes:**
  - `numa_node` - NUMA node ID as string (`"0"`, `"1"`, etc.)
  - `type` - Locality type:
    - `local_node` - Allocations local to this node (optimal)
    - `other_node` - Allocations on remote nodes (sub-optimal)
- **Description:** NUMA memory allocation locality by type (delta since last collection)
- **Source:** `NUMANodeStatistics.Delta.LocalNode`, `Delta.OtherNode`
- **Datadog Queries:**

  ```
  # Local allocation rate (optimal NUMA locality)
  rate(system.memory.numa.locality{type:local_node}) by {numa_node}

  # Remote allocation rate (NUMA penalty)
  rate(system.memory.numa.locality{type:other_node}) by {numa_node}

  # NUMA locality ratio (local / (local + other))
  rate(system.memory.numa.locality{type:local_node}) /
  (rate(system.memory.numa.locality{type:local_node}) +
   rate(system.memory.numa.locality{type:other_node}))
  by {numa_node}

  # Nodes with poor locality (high remote allocations)
  rate(system.memory.numa.locality{type:other_node}) by {numa_node}

  # Alert on degraded NUMA locality (< 80% local)
  (rate(system.memory.numa.locality{type:local_node}) /
   (rate(system.memory.numa.locality{type:local_node}) +
    rate(system.memory.numa.locality{type:other_node}))) < 0.8
  ```

**Operational insight:** High `other_node` rates indicate poor NUMA locality, causing memory access latency. Ideal workloads have >90% local allocations. Poor locality suggests process migration, memory pressure, or incorrect NUMA pinning.

## Process Data (OTEL Logs, Not Metrics)

**Important:** Process data is exported as **OTEL structured logs**, not time-series metrics. This avoids cardinality explosion while providing rich, queryable process snapshots.

### Why Logs Instead of Metrics?

Process data is fundamentally better suited for logs:

- **High-dimensional** (24+ fields per process)
- **Transient** (PIDs change constantly)
- **Contextual** (needs full command lines, paths)
- **Snapshot-based** (periodic state, not continuous trends)

**Metrics approach problems:**

- 100 processes × 10 metrics = 1,000 series per node
- 100-node cluster = 100,000 series = **$5,000-15,000/month** (unacceptable cost)
- PID churn creates new series constantly
- Can't include rich context (command lines, etc.)

**Logs approach benefits:**

- ✅ No cardinality problem (logs ≠ time series)
- ✅ Full process details (all 24+ fields)
- ✅ Cost-effective (~$12-43/month for 100 nodes)
- ✅ Rich search/filtering in log aggregators
- ✅ Natural fit for snapshot data

### Process Log Format

The agent implements "`top`-like" behavior: every 30s (configurable), the **Process Collector** captures and sorts all processes by CPU%, then limits to the **top 20** (configurable via `TopProcessCount`). The OTEL log transformer receives these pre-sorted, pre-limited processes and exports each as a structured OTEL log entry.

#### Log Entry Structure

**One log entry per process** (OTEL semantic conventions):

```json
{
  "timestamp": "2025-10-06T14:30:00.123Z",
  "severity": "INFO",
  "body": "Process snapshot: rank 1 by CPU",
  "attributes": {
    "log.type": "process.snapshot",
    "snapshot.rank": 1,
    "snapshot.sort_by": "cpu_percent",
    "snapshot.total_processes": 247,

    "host.name": "k8s-node-01",
    "k8s.cluster.name": "prod-cluster",

    "process.pid": 12345,
    "process.parent_pid": 1,
    "process.executable.name": "kubelet",
    "process.command_line": "/usr/bin/kubelet --config=/etc/kubernetes/kubelet-config.yaml",
    "process.runtime.state": "R",

    "process.cpu.utilization": 0.452,
    "process.cpu.time": 182934,

    "process.memory.virtual": 2147483648,
    "process.memory.rss": 524288000,
    "process.memory.pss": 487234560,
    "process.memory.uss": 456789012,

    "process.thread.count": 42,
    "process.open_file_descriptors": 128,

    "process.context_switches.voluntary": 9234567,
    "process.context_switches.involuntary": 23456,

    "process.nice": 0,
    "process.priority": 20,
    "process.start_time": 1696157700
  }
}
```

### Log Attributes Reference

| Attribute | Type | Description | Source |
|-----------|------|-------------|--------|
| `log.type` | string | Always `"process.snapshot"` | - |
| `snapshot.rank` | int | Rank in top-N (1-20) | Calculated |
| `snapshot.sort_by` | string | Sorting criteria: `"cpu_percent"` | Configuration |
| `snapshot.total_processes` | int | Total processes on node | Count |
| **Process Identification** ||||
| `process.pid` | int64 | Process ID | `/proc/[pid]/stat` |
| `process.parent_pid` | int64 | Parent process ID | `/proc/[pid]/stat` (PPID) |
| `process.executable.name` | string | Command name | `/proc/[pid]/comm` |
| `process.command_line` | string | Full command line with args | `/proc/[pid]/cmdline` |
| `process.runtime.state` | string | Process state (R/S/D/Z/T) | `/proc/[pid]/stat` |
| **CPU Metrics** ||||
| `process.cpu.utilization` | float64 | CPU usage ratio (0-1, e.g., 0.45 = 45%) | Calculated from `/proc/[pid]/stat` |
| `process.cpu.time` | int64 | Total CPU time in ticks | `/proc/[pid]/stat` (utime+stime) |
| **Memory Metrics** ||||
| `process.memory.virtual` | int64 | Virtual memory size (bytes) | `/proc/[pid]/stat` (VSZ) |
| `process.memory.rss` | int64 | Resident set size (bytes) | `/proc/[pid]/stat` (RSS) |
| `process.memory.pss` | int64 | Proportional set size (bytes) | `/proc/[pid]/smaps_rollup` |
| `process.memory.uss` | int64 | Unique set size (bytes) | `/proc/[pid]/smaps_rollup` |
| **Other Metrics** ||||
| `process.thread.count` | int64 | Number of threads | `/proc/[pid]/stat` |
| `process.open_file_descriptors` | int64 | Open file descriptors | `/proc/[pid]/fd/` count |
| `process.context_switches.voluntary` | int64 | Voluntary context switches | `/proc/[pid]/status` |
| `process.context_switches.involuntary` | int64 | Involuntary context switches | `/proc/[pid]/status` |
| `process.nice` | int64 | Nice value (-20 to 19) | `/proc/[pid]/stat` |
| `process.priority` | int64 | Priority value | `/proc/[pid]/stat` |
| `process.start_time` | int64 | Process start time (Unix timestamp) | Calculated from boot time + start ticks |

### Example Queries (Datadog)

#### Top CPU Consumers Across Cluster

```
@log.type:process.snapshot @process.cpu.utilization:>0.5
| top @process.executable.name by @host.name
```

#### Memory-Heavy Processes on Specific Node

```
@host.name:k8s-node-01 @log.type:process.snapshot
| sort @process.memory.rss desc
| limit 10
```

#### Track Specific Process Over Time

```
@process.executable.name:kubelet @log.type:process.snapshot
| timeseries avg(@process.cpu.utilization) by @host.name
```

#### Detect High Context Switch Rates

```
@log.type:process.snapshot @process.context_switches.involuntary:>10000
| top @process.executable.name
```

#### Find Processes with Many Open Files

```
@log.type:process.snapshot @process.open_file_descriptors:>500
| table @host.name, @process.executable.name, @process.pid, @process.open_file_descriptors
```

#### Process State Distribution

```
@log.type:process.snapshot
| stats count by @process.runtime.state
```

### Log Volume Estimate

**100-node cluster, top 20 processes every 30s:**

| Metric | Value |
|--------|-------|
| **Log entries/minute** | 4,000 (20 processes × 2 collections/min × 100 nodes) |
| **Log entries/hour** | 240,000 |
| **Data volume/day** | ~4.3 GB |
| **Estimated cost** (Datadog) | **$12-43/month** |

**vs Metrics Approach:**

- Naive (all processes): $5,000-15,000/month (100,000 series)
- Tiered (filtered): $21-72/month (14,500 series, limited context)
- **Logs (implemented)**: $12-43/month (full context, no cardinality) ✅

### Configuration

Process log export is currently **hardcoded with these defaults:**

- **Enabled:** Yes (when OTEL log exporter is configured)
- **Top-N count:** 20 processes
- **Sort criteria:** CPU percentage (descending)
- **Collection interval:** Inherits from process collector (typically 30s)
- **All fields included:** Yes (24+ attributes per process)

Future enhancement: Configurable top-N count, sort criteria, and field selection.

### Operational Insights

**What to look for:**

1. **CPU hotspots:**
   - Processes with `cpu.utilization > 0.8` sustained over time
   - Unexpected high-CPU processes appearing in top-N

2. **Memory leaks:**
   - Processes with steadily increasing `memory.rss` over time
   - Compare `memory.rss` vs `memory.pss` (PSS = fair share accounting)

3. **File descriptor exhaustion:**
   - Processes approaching system limits (`open_file_descriptors > 1000`)
   - Monitor `ulimit -n` against actual FD count

4. **Context switch storms:**
   - High `context_switches.involuntary` indicates CPU contention
   - Compare voluntary vs involuntary ratios

5. **Process churn:**
   - Frequent PID changes for same `executable.name`
   - May indicate crash loops or intentional restarts

**Alert Examples:**

```datadog
# Alert on high CPU usage
@log.type:process.snapshot @process.cpu.utilization:>0.9

# Alert on memory-heavy processes
@log.type:process.snapshot @process.memory.rss:>4000000000

# Alert on file descriptor pressure
@log.type:process.snapshot @process.open_file_descriptors:>5000
```

### Implementation Details

- **Transformer:** `internal/metrics/consumers/otel/log_transformer.go` - Converts process snapshots to OTEL logs
- **Collector:** `pkg/performance/collectors/process.go` - Handles process collection, sorting, and top-N selection
- **Selection:** Process collector sorts by CPU% and limits to `TopProcessCount` (default 20)
- **Architecture:** Transformer consumes pre-sorted, pre-limited processes (no re-sorting)
- **Attributes:** Follow OTEL semantic conventions for process telemetry
- **Emit frequency:** Every process collection interval (typically 30s)

## Metrics NOT Exported

The following collector types are **not** exported as time-series metrics. They are used as resource attributes or metadata:

- **MetricTypeCPUInfo** - Static CPU hardware information
- **MetricTypeMemoryInfo** - Static memory configuration
- **MetricTypeDiskInfo** - Static disk hardware details
- **MetricTypeNetworkInfo** - Static network interface configuration

These info collectors provide context but don't generate time-series data.

## Common Query Patterns

### Aggregation Across Hosts

```datadog
# Average CPU utilization across cluster
avg:system.cpu.utilization{state:user,k8s.cluster.name:prod} by {host.name}

# Total network bandwidth for cluster
sum:rate(system.network.io{direction:transmit,k8s.cluster.name:prod})

# Memory usage percentage per node
(avg:system.memory.usage{state:used} /
 (avg:system.memory.usage{state:used} + avg:system.memory.usage{state:available})) * 100
 by {host.name}
```

### Rate Calculations for Counters

All counter metrics require `rate()` to get meaningful per-second values:

```datadog
# Disk write throughput in MB/s
rate(system.disk.io{direction:write,device:sda}) / 1048576

# Network packet rate
rate(system.network.packets{device:eth0,direction:receive})

# TCP connection establishment rate
rate(system.network.connections{protocol:tcp,state:ESTABLISHED})
```

### Top-N Queries

```datadog
# Top 5 disks by write IOPS
top(rate(system.disk.operations{direction:write}) by {device}, 5, 'mean', 'desc')

# Top 3 network interfaces by bandwidth
top(rate(system.network.io{direction:transmit}) by {device}, 3, 'mean', 'desc')
```

### Anomaly Detection

```datadog
# Detect abnormal CPU I/O wait
anomalies(avg:system.cpu.utilization{state:iowait}, 'basic', 2)

# Detect memory usage spikes
anomalies(avg:system.memory.usage{state:used}, 'agile', 3)
```

## Metric Transformation Details

### Field Mapping: Collector → OTEL

| Collector Type | Struct Field | OTEL Metric | Transformation |
|----------------|--------------|-------------|----------------|
| LoadStats | Load1Min | system.cpu.load_average.1m | Direct value |
| MemoryStats | MemFree | system.memory.usage{state:free} | kB → bytes (× 1024) |
| CPUStats | User | system.cpu.utilization{state:user} | Time delta → fraction of total |
| DiskStats | SectorsRead | system.disk.io{direction:read} | Sectors → bytes (× 512) |
| NetworkStats | RxBytes | system.network.io{direction:receive} | Direct value |
| TCPStats | ConnectionsByState["ESTABLISHED"] | system.network.connections{state:ESTABLISHED} | Direct count |

### Unit Conversions

- **Memory:** `/proc/meminfo` values in kB → multiply by 1024 for bytes
- **Disk:** Sector counts → multiply by 512 for bytes
- **CPU:** Time values (jiffies) → calculate fraction of total time
- **Network:** Bytes and packets are direct from `/proc/net/dev`

## Delta Calculation Requirements

### Counter Metrics and Delta Mode

All OTEL counter metrics exported by the Antimetal Agent use **delta values** rather than cumulative kernel counters. This ensures correct OpenTelemetry semantics where `counter.Add()` receives increments (deltas) instead of cumulative totals.

**Why Delta Mode is Required:**

OpenTelemetry counters expect:

```go
counter.Add(ctx, 10)  // "10 new events since last collection"
counter.Add(ctx, 5)   // "5 more new events"
// OTEL SDK maintains cumulative: 0 → 10 → 15
```

Without delta calculations:

```go
counter.Add(ctx, 1000)  // Cumulative value from /proc
counter.Add(ctx, 1010)  // Next cumulative value
// Result: 1000 + 1010 = 2010 (INCORRECT!)
```

### Configuration

Delta mode is **enabled by default** in the performance manager:

```go
performance.DefaultDeltaConfig()
// Returns: DeltaConfig{Mode: DeltaModeEnabled}
```

This ensures all counter metrics use delta values:

- TCP counters: `stats.Delta.ActiveOpens`, `stats.Delta.RetransSegs`, etc.
- Disk counters: `stats.Delta.ReadsCompleted`, `stats.Delta.SectorsRead`, etc.
- Network counters: `stats.Delta.RxBytes`, `stats.Delta.TxPackets`, etc.
- System counters: `stats.Delta.Interrupts`, `stats.Delta.ContextSwitches`

### Gauge vs Counter Behavior

**Gauges** use instantaneous values (no delta calculation needed):

- `system.network.connections{state:ESTABLISHED}` - current connection count
- `system.network.tcp.connection.established` - current established count
- `system.memory.usage{state:free}` - current free memory

**Counters** use delta values (change since last collection):

- `system.network.tcp.connection.opens` - new connections opened (delta)
- `system.disk.operations` - new I/O operations completed (delta)
- `system.network.tcp.retrans_segs` - new retransmissions (delta)

### First Collection Behavior

On the **first collection**, delta data is not available (`stats.Delta == nil`):

- Counter metrics are **skipped** (no baseline for delta calculation)
- Gauge metrics are **exported** (instantaneous values don't need history)
- Subsequent collections export counter deltas normally

### Delta Calculation Internals

The performance collectors use `DeltaCalculator` to compute deltas:

1. **Store previous values** in collector state
2. **Calculate delta** on each collection:

   ```go
   delta = currentValue - previousValue
   ```

3. **Handle counter resets** (e.g., system reboot):
   - If `currentValue < previousValue`, counter reset detected
   - Delta calculation skipped, new baseline established
4. **Time-based rates** (optional):

   ```go
   ratePerSec = delta / collectionInterval.Seconds()
   ```

### Query Implications

**Datadog queries work identically to Prometheus:**

```datadog
# Cumulative counter (OTEL SDK maintains this)
system.network.tcp.connection.opens{type:active}

# Rate per second (standard for all counters)
rate(system.network.tcp.connection.opens{type:active})

# Delta over time window
increase(system.network.tcp.connection.opens{type:active}[5m])
```

This matches industry-standard observability platforms where:

- Counters are always monotonically increasing
- `rate()` is used to calculate per-second rates
- The platform handles aggregation and rollups

### Troubleshooting Delta Issues

**Symptom:** Counter metrics not appearing

- **Cause:** Delta mode disabled or first collection
- **Solution:** Verify `DeltaConfig.Mode == DeltaModeEnabled` in logs

**Symptom:** Counter values seem too high

- **Cause:** Using cumulative values instead of deltas (bug)
- **Solution:** Check transformer uses `stats.Delta.*` not `stats.*`

**Symptom:** Gaps in counter data after restarts

- **Cause:** Expected behavior - delta calculation resets baseline
- **Solution:** Normal; counters resume after second collection

## Troubleshooting

### Metric Not Appearing in Datadog

1. **Check telemetry distro filter:**

   ```
   telemetry.distro.name:antimetal-agent
   ```

2. **Verify collector is enabled:**
   Check agent logs for collector initialization

3. **Check metric type:**
   - Counters need `rate()` function
   - Gauges show instant values

4. **Verify attribute spelling:**
   - Use exact values: `state:user` not `state:User`
   - Device names are case-sensitive: `device:sda` not `device:SDA`

### High Cardinality Issues

If Datadog shows cardinality warnings:

- **CPU metrics:** High cardinality from `cpu` tag (one per core)
- **Disk metrics:** High cardinality from `device` tag
- **Network metrics:** High cardinality from `device` tag

**Solution:** Use aggregation and filtering to reduce cardinality:

```datadog
# Instead of: avg:system.cpu.utilization{*} by {cpu}
# Use:        avg:system.cpu.utilization{*}  # Aggregate across CPUs
```

## References

- [OpenTelemetry Integration](OpenTelemetry-Integration) - OTEL configuration and setup
- [Performance Collectors](Performance-Collectors) - Collector implementation details
- [Metrics Pipeline Architecture](Metrics-Pipeline-Architecture) - How metrics flow through the system
- Code reference: `internal/metrics/consumers/otel/transformer.go` - Metric transformation logic
