# PerfData Consumer

## Overview

The PerfData Consumer writes CPU profiling data to perf.data files, the native format used by Linux perf tools. This enables local analysis using powerful tools like `perf report`, FlameGraph scripts, and other performance analysis utilities that work with the perf ecosystem.

The consumer implements file rotation, retention management, and supports both seekable file mode and streaming pipe mode for compatibility with various analysis workflows.

## Purpose and Use Cases

### Why perf.data Format?

The perf.data format is the standard for Linux performance analysis:

- **Universal tool support**: Works with `perf report`, `perf script`, hotspot, FlameGraph
- **Rich ecosystem**: Decades of tooling and scripts
- **Offline analysis**: Analyze profiles without network dependencies
- **Full fidelity**: Preserves all profiling details
- **Scriptable**: Easy to automate analysis workflows

### Common Use Cases

1. **Local Development**: Analyze performance on developer machines
2. **Debugging Production Issues**: Capture profiles for offline analysis
3. **CI/CD Performance Tests**: Archive profiles with test results
4. **Compliance/Audit**: Store profiles for compliance requirements
5. **Advanced Analysis**: Use specialized perf tools for deep investigation

## Architecture

### File Management Flow

```mermaid
graph TD
    A[ProfileStats<br/>from eBPF] --> B[PerfData Consumer]

    B --> C{Check Rotation}
    C -->|Time-based| D[Rotate by Time<br/>Hourly default]
    C -->|Size-based| E[Rotate by Size<br/>100MB default]
    C -->|No rotation| F[Continue Writing]

    D --> G[Create New File<br/>profile_TIMESTAMP.data]
    E --> G
    F --> H[Write Records]
    G --> H

    H --> I[perf.data File]
    I --> J[File Retention<br/>Keep last N files]

    J --> K[Analysis Tools<br/>perf report, FlameGraph]

    style A fill:#e3f2fd
    style B fill:#fff3e0
    style I fill:#f3e5f5
    style K fill:#e8f5e9
```

### Data Format Structure

```
perf.data file structure:
┌─────────────────────────┐
│    perf_file_header     │  File magic, version, sections
├─────────────────────────┤
│   perf_event_header     │  Record type, size
│   PERF_RECORD_SAMPLE    │  Stack trace, PID, TID, time
├─────────────────────────┤
│   perf_event_header     │
│   PERF_RECORD_SAMPLE    │  Another sample
├─────────────────────────┤
│         ...             │  More samples
└─────────────────────────┘
```

## Configuration

### Basic Setup

Enable perf.data file generation with default settings:

```bash
./agent \
  --enable-profiling-perfdata \
  --profiling-perfdata-path=/var/lib/antimetal/profiles
```

### Configuration Options

| Flag | Default | Description |
|------|---------|-------------|
| `--enable-profiling-perfdata` | `false` | Enable perf.data consumer |
| `--profiling-perfdata-path` | `/tmp/profiles` | Output directory for perf.data files |
| `--profiling-perfdata-mode` | `file` | Output mode: "file" or "pipe" |
| `--profiling-perfdata-rotation` | `1h` | Rotation interval (time-based) |
| `--profiling-perfdata-max-size` | `100MB` | Maximum file size before rotation |
| `--profiling-perfdata-max-files` | `24` | Number of files to retain |

### Advanced Configuration Examples

#### High-Volume Production Setup

```bash
./agent \
  --enable-profiling-perfdata \
  --profiling-perfdata-path=/data/profiles \
  --profiling-perfdata-rotation=30m \
  --profiling-perfdata-max-size=500MB \
  --profiling-perfdata-max-files=48
```

#### Development/Debug Setup

```bash
./agent \
  --enable-profiling-perfdata \
  --profiling-perfdata-path=./profiles \
  --profiling-perfdata-rotation=5m \
  --profiling-perfdata-max-size=10MB \
  --profiling-perfdata-max-files=5
```

## File Format Details

### PERF_RECORD_SAMPLE Structure

The consumer writes standard PERF_RECORD_SAMPLE records:

```c
struct perf_event_header {
    uint32_t type;    // PERF_RECORD_SAMPLE = 9
    uint16_t misc;    // PERF_RECORD_MISC_USER/KERNEL
    uint16_t size;    // Total record size
};

struct perf_sample {
    uint64_t identifier;     // Event ID
    uint64_t ip;            // Instruction pointer
    uint32_t pid, tid;      // Process and thread ID
    uint64_t time;          // Timestamp
    uint32_t cpu, reserved; // CPU number
    uint64_t period;        // Sample period
    uint64_t nr_ips;        // Stack depth
    uint64_t ips[];         // Stack addresses
};
```

### File vs Pipe Mode

#### File Mode (Default)

- **Seekable**: Random access for analysis tools
- **Headers**: Full perf.data headers written
- **Features**: Supports all perf features
- **Tools**: Works with all perf tools

```bash
# Output: profile_20240115_143022.data
perf report -i profile_20240115_143022.data
```

#### Pipe Mode

- **Streaming**: Write-only, no seeking
- **Minimal headers**: Pipe-compatible format
- **Real-time**: Can pipe to analysis tools
- **Compact**: No feature sections

```bash
# Stream directly to perf
tail -f profile_pipe.data | perf report -i -
```

## File Management

### Rotation Strategy

Files are rotated based on two criteria:

1. **Time-based rotation**: New file every interval
   ```
   profile_20240115_140000.data  # 2:00 PM
   profile_20240115_150000.data  # 3:00 PM
   profile_20240115_160000.data  # 4:00 PM
   ```

2. **Size-based rotation**: New file when size exceeded
   ```
   profile_20240115_140000.data  # 100 MB (full)
   profile_20240115_140532.data  # Started at 14:05:32
   ```

### Retention Policy

Old files are automatically deleted:

```go
type RetentionPolicy struct {
    MaxFiles     int   // Keep last N files
    MaxAge       time.Duration  // Delete files older than
    MaxTotalSize int64 // Total size limit
}
```

Example with 24-file retention:
```
/var/lib/antimetal/profiles/
├── profile_20240114_140000.data  # Oldest (will be deleted next)
├── profile_20240114_150000.data
├── ...
├── profile_20240115_130000.data
└── profile_20240115_140000.data  # Newest (currently writing)
```

### File Naming Convention

Files follow a predictable naming pattern:

```
profile_YYYYMMDD_HHMMSS.data
```

Examples:
- `profile_20240115_143022.data` - Jan 15, 2024 at 14:30:22
- `profile_20240115_143022.data.tmp` - Temporary during write
- `profile_20240115_143022.data.old` - Previous version (if exists)

## Analysis Workflows

### Using perf report

Basic analysis with perf report:

```bash
# Interactive TUI interface
perf report -i profile_20240115_140000.data

# Generate text report
perf report -i profile_20240115_140000.data --stdio

# Filter by process
perf report -i profile_20240115_140000.data --pid=1234

# Show call graph
perf report -i profile_20240115_140000.data -g
```

### Generating Flame Graphs

Create flame graphs using Brendan Gregg's scripts:

```bash
# Clone FlameGraph repository
git clone https://github.com/brendangregg/FlameGraph

# Convert perf.data to flame graph
perf script -i profile_20240115_140000.data | \
  FlameGraph/stackcollapse-perf.pl | \
  FlameGraph/flamegraph.pl > profile.svg

# Open in browser
firefox profile.svg
```

### Automated Analysis Pipeline

Script for continuous analysis:

```bash
#!/bin/bash
# analyze-profiles.sh

PROFILE_DIR="/var/lib/antimetal/profiles"
OUTPUT_DIR="/var/www/flamegraphs"

for profile in $PROFILE_DIR/profile_*.data; do
    basename=$(basename $profile .data)
    if [ ! -f "$OUTPUT_DIR/$basename.svg" ]; then
        perf script -i $profile | \
          stackcollapse-perf.pl | \
          flamegraph.pl > "$OUTPUT_DIR/$basename.svg"
        echo "Generated $basename.svg"
    fi
done
```

### Integration with CI/CD

Archive profiles with test results:

```yaml
# .github/workflows/perf-test.yml
- name: Run performance test
  run: |
    ./agent --enable-profiling-perfdata &
    ./run-perf-tests.sh

- name: Archive profiles
  uses: actions/upload-artifact@v2
  with:
    name: perf-profiles
    path: /var/lib/antimetal/profiles/*.data
```

## Performance Characteristics

### Resource Usage

| Metric | Value | Description |
|--------|-------|-------------|
| **Disk I/O** | 10-100 KB/s | Depends on sampling rate |
| **File Size** | 1-10 MB/hour | Varies with workload |
| **CPU Overhead** | <0.1% | Binary serialization |
| **Memory Buffer** | 4 KB | Configurable write buffer |
| **Inode Usage** | 24-48 files | Based on retention setting |

### Write Performance

- **Buffered writes**: 4KB buffer by default
- **Async I/O**: Non-blocking file operations
- **Batch writing**: Multiple samples per write
- **Compression**: Not used (tools expect raw format)

### Disk Space Planning

Estimate disk usage:

```
Space = (Samples/sec × Bytes/sample × Seconds) × Retention

Example:
- 100 samples/sec
- 64 bytes/sample average
- 3600 seconds/hour
- 24 hours retention

Space = 100 × 64 × 3600 × 24 = ~550 MB
```

## Troubleshooting

### Common Issues

#### Permission Denied

**Symptoms**:
```
failed to create profile file: permission denied
```

**Solutions**:
- Check directory permissions
- Ensure agent user can write to path
- Create directory with proper ownership

```bash
mkdir -p /var/lib/antimetal/profiles
chown antimetal:antimetal /var/lib/antimetal/profiles
chmod 755 /var/lib/antimetal/profiles
```

#### Disk Full

**Symptoms**:
```
write profile: no space left on device
```

**Solutions**:
- Check disk space: `df -h /var/lib/antimetal`
- Reduce retention: `--profiling-perfdata-max-files=12`
- Increase rotation frequency
- Move to larger disk

#### Corrupted Files

**Symptoms**:
```
perf report: failed to process sample
```

**Solutions**:
- Check file was fully written
- Verify no concurrent writers
- Try pipe mode for streaming

### Validation

Verify files are being created:

```bash
# List recent files
ls -lht /var/lib/antimetal/profiles/ | head

# Check file format
file /var/lib/antimetal/profiles/profile_*.data
# Should show: "data" or specific perf format

# Validate with perf
perf report -i profile_20240115_140000.data --header-only

# Count samples
perf report -i profile_20240115_140000.data --stdio | grep -c PERF_RECORD_SAMPLE
```

### Debug Logging

Enable verbose logging:

```bash
LOG_LEVEL=debug ./agent --enable-profiling-perfdata ...

# Look for:
"PerfData consumer started"
"Creating new profile file"
"Rotating profile file"
"Writing batch of N samples"
```

## Advanced Usage

### Custom Analysis Scripts

Process perf.data with custom scripts:

```python
#!/usr/bin/env python3
# analyze_hotspots.py

import subprocess
import json

def analyze_profile(filename):
    # Run perf script
    result = subprocess.run(
        ['perf', 'script', '-i', filename],
        capture_output=True,
        text=True
    )

    # Parse output and find hotspots
    hotspots = {}
    for line in result.stdout.splitlines():
        if 'cycles' in line:
            # Extract function name
            parts = line.split()
            if len(parts) > 4:
                func = parts[4]
                hotspots[func] = hotspots.get(func, 0) + 1

    # Report top 10
    for func, count in sorted(hotspots.items(),
                              key=lambda x: x[1],
                              reverse=True)[:10]:
        print(f"{func}: {count} samples")
```

### Real-time Monitoring

Monitor profiles as they're generated:

```bash
#!/bin/bash
# monitor-profiles.sh

inotifywait -m /var/lib/antimetal/profiles -e create |
while read path action file; do
    if [[ "$file" =~ .*\.data$ ]]; then
        echo "New profile: $file"
        # Quick analysis
        perf report -i "$path/$file" --stdio | head -20
    fi
done
```

### Merging Multiple Files

Combine profiles for longer time windows:

```bash
# Merge multiple perf.data files
perf script -i profile_1.data > combined.script
perf script -i profile_2.data >> combined.script
perf script -i profile_3.data >> combined.script

# Generate combined flame graph
cat combined.script | stackcollapse-perf.pl | flamegraph.pl > combined.svg
```

## Comparison with Other Consumers

| Feature | PerfData | Datadog | OTLP |
|---------|----------|---------|------|
| **Network Required** | No | Yes | Yes |
| **Storage Location** | Local disk | Remote | Remote |
| **Analysis Tools** | perf, FlameGraph | Datadog UI | Grafana, etc |
| **Retention Control** | Full | Limited | Varies |
| **Symbol Resolution** | perf tools | Datadog | Backend-dependent |
| **Offline Analysis** | Yes | No | No |
| **Raw Data Access** | Yes | No | Limited |

## Best Practices

### Deployment

1. **Dedicated partition**: Use separate partition for profiles
2. **SSD storage**: Prefer SSD for write performance
3. **Monitor disk usage**: Set up alerts for disk space
4. **Backup strategy**: Archive important profiles

### Configuration

1. **Right-size retention**: Balance disk space vs history
2. **Rotation frequency**: Match analysis workflow
3. **Buffer size**: Tune for write patterns
4. **File permissions**: Secure but accessible

### Analysis Workflow

1. **Automate processing**: Script common analysis tasks
2. **Archive results**: Save flame graphs, not just raw data
3. **Compare profiles**: Track performance over time
4. **Correlate events**: Link profiles to deployments

### Security

1. **Access control**: Limit who can read profiles
2. **Sensitive data**: Profiles may contain function names
3. **Compliance**: Follow data retention policies
4. **Encryption**: Consider encrypting archived profiles

## Integration Examples

### With Monitoring Stack

Alert on profile generation:

```yaml
# prometheus rule
- alert: HighProfileVolume
  expr: rate(profile_files_created[5m]) > 10
  annotations:
    summary: "High profile generation rate"
```

### With Log Aggregation

Correlate with application logs:

```bash
# Find profiles during incident
incident_start="2024-01-15 14:00:00"
incident_end="2024-01-15 14:30:00"

find /var/lib/antimetal/profiles -name "*.data" \
  -newermt "$incident_start" \
  ! -newermt "$incident_end"
```

### With Backup Systems

Include in backup strategy:

```bash
# Backup profiles older than 1 day
find /var/lib/antimetal/profiles -name "*.data" -mtime +1 \
  -exec aws s3 cp {} s3://backups/profiles/ \;
```

## Limitations

### Current Limitations

1. **No symbol resolution**: Addresses shown as hex
2. **No compression**: Files stored uncompressed
3. **Limited metadata**: Basic PERF_RECORD_SAMPLE only
4. **No indexing**: Linear search for specific times

### Format Limitations

1. **Binary format**: Not human-readable
2. **Tool dependency**: Requires perf tools
3. **Platform specific**: Linux-only format
4. **Version sensitivity**: Format can change

## Future Enhancements

### Planned Features

1. **Compression**: Optional gzip compression
2. **Symbol embedding**: Include symbol information
3. **Metadata enrichment**: Add container/k8s labels
4. **Format options**: Support for CTF, protobuf
5. **Cloud upload**: Direct upload to S3/GCS

### Potential Improvements

1. **Adaptive rotation**: Based on activity level
2. **Smart retention**: Keep interesting profiles longer
3. **Incremental analysis**: Process as written
4. **Format conversion**: Export to other formats

## Related Documentation

- [Profiling-Consumers](Profiling-Consumers) - Consumer architecture overview
- [Profiler-Collector](Profiler-Collector) - eBPF profiler implementation
- [ProfileCollectionConfig](ProfileCollectionConfig) - Profiler configuration
- [Datadog-Profiling-Integration](Datadog-Profiling-Integration) - Cloud-based alternative
- [OTLP-Profiling-Consumer](OTLP-Profiling-Consumer) - OTLP export option

## External References

- [perf.data Format Documentation](https://github.com/torvalds/linux/blob/master/tools/perf/Documentation/perf.data-file-format.txt)
- [Linux perf Tutorial](https://perf.wiki.kernel.org/index.php/Tutorial)
- [FlameGraph Repository](https://github.com/brendangregg/FlameGraph)
- [perf Examples](https://www.brendangregg.com/perf.html)
- [Hotspot GUI for perf](https://github.com/KDAB/hotspot)