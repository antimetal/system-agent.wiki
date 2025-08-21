# mimalloc Profiling

## Overview

mimalloc is Microsoft's compact and performant general-purpose memory allocator that emphasizes excellent performance while maintaining security and concurrent access capabilities. Developed initially by Daan Leijen for the runtime systems of the Koka and Lean languages, mimalloc has evolved into a production-ready allocator that outperforms leading alternatives like tcmalloc and jemalloc across diverse workloads.

**Key Characteristics:**
- **Lowest overhead among major allocators** (~2% performance impact)
- **Limited but efficient profiling capabilities** focused on debugging rather than comprehensive leak detection  
- **Excellent cross-platform support** for Windows, Linux, and macOS
- **Thread-safe design** using free list sharding to increase locality and avoid contention
- **Security-focused** with built-in protection against heap corruption and buffer overflows

Unlike specialized profiling allocators like jemalloc or tcmalloc, mimalloc prioritizes raw performance and security while providing basic debugging capabilities for development environments.

## Performance Characteristics

### Overhead Analysis
- **Performance Overhead:** ~2% (lowest among major allocators)
- **Memory Overhead:** Similar footprint to other allocators, up to 25% better in optimal cases
- **Accuracy:** Medium (limited to basic statistics and debugging features)
- **False Positives:** Low (when using debug/secure modes)
- **Production Ready:** Yes, extensively used in Microsoft products
- **Platforms:** Windows (primary), Linux, macOS, embedded systems

### Benchmark Results
In comprehensive benchmarks, mimalloc consistently outperforms other leading allocators:
- **13% speedup** over tcmalloc in the Lean theorem prover (large concurrent workload)
- **7% performance improvement** over tcmalloc on Redis
- **14% performance improvement** over jemalloc on Redis
- **Consistent performance** across diverse workload patterns

## System-Agent Implementation Plan

### LD_PRELOAD Integration (Linux/macOS)

```bash
# Basic LD_PRELOAD deployment
export LD_PRELOAD=/usr/local/lib/libmimalloc.so
export MIMALLOC_SHOW_STATS=1

# Application startup with mimalloc
LD_PRELOAD=/usr/local/lib/libmimalloc.so.2 your_application
```

### DLL Injection (Windows)

```cpp
// Dynamic loading approach
HMODULE hMimalloc = LoadLibrary(L"mimalloc.dll");
if (hMimalloc) {
    // Override default allocators
    mi_malloc_ptr = (mi_malloc_fun)GetProcAddress(hMimalloc, "mi_malloc");
    mi_free_ptr = (mi_free_fun)GetProcAddress(hMimalloc, "mi_free");
}
```

### Environment Variable Configuration

```bash
# Enable statistics collection
export MIMALLOC_SHOW_STATS=1

# Secure mode (with performance impact)
export MIMALLOC_SECURE=1

# Debug mode (development only)
export MIMALLOC_DEBUG=1

# Page reset behavior
export MIMALLOC_PAGE_RESET=0

# Large object threshold (default 32KB)
export MIMALLOC_LARGE_OS_PAGES=1
```

### Statistics Collection APIs

```c
#include <mimalloc.h>

// Merge thread-local statistics with global stats
mi_stats_merge();

// Print current statistics to stdout
mi_stats_print(NULL);

// Get process memory information
mi_process_info_t info;
mi_process_info(&info.elapsed_msecs, &info.user_msecs, &info.system_msecs,
                &info.current_rss, &info.peak_rss, &info.current_commit, &info.peak_commit, &info.page_faults);

// Reset statistics counters
mi_stats_reset();
```

### Integration with System-Agent

```go
// Example Go integration using CGO
package main

/*
#cgo LDFLAGS: -lmimalloc
#include <mimalloc.h>
#include <stdlib.h>

static void collect_mimalloc_stats(long* current_rss, long* current_commit) {
    size_t elapsed, user_time, sys_time, rss, peak_rss, commit, peak_commit, page_faults;
    mi_process_info(&elapsed, &user_time, &sys_time, &rss, &peak_rss, &commit, &peak_commit, &page_faults);
    *current_rss = (long)rss;
    *current_commit = (long)commit;
    mi_stats_merge();  // Merge thread-local stats
}
*/
import "C"

func collectMimallocMetrics() map[string]interface{} {
    var rss, commit C.long
    C.collect_mimalloc_stats(&rss, &commit)
    
    return map[string]interface{}{
        "current_rss":    int64(rss),
        "current_commit": int64(commit),
        "allocator":      "mimalloc",
    }
}
```

## Production Deployments

### Microsoft Products
- **Extensively used** in Microsoft's internal systems and products
- **Koka language runtime** - Original deployment target
- **Lean theorem prover** - Demonstrated significant performance improvements
- **Azure services** - Selected components using mimalloc for performance optimization

### Industry Adoption
- **Growing adoption** in performance-critical applications where allocator overhead matters
- **Embedded systems** - Particularly suited due to low overhead and predictable behavior  
- **Game development** - Used in scenarios requiring consistent, low-latency memory allocation
- **High-frequency trading** - Deployed where microsecond-level performance matters

### Production Considerations
```bash
# Production deployment checklist
# 1. Use release builds (never debug mode in production)
export MIMALLOC_DEBUG=0

# 2. Enable statistics only when needed (small overhead)
export MIMALLOC_SHOW_STATS=0

# 3. Consider secure mode for security-sensitive applications
export MIMALLOC_SECURE=1  # ~3-5% performance impact

# 4. Monitor RSS and commit memory via process_info API
# 5. Plan for statistics collection from long-running threads
```

## Academic & Research References

### Primary Research Paper
**"mimalloc: Free List Sharding in Action"**
- **Authors:** Daan Leijen, Ben Zorn, Leonardo de Moura (Microsoft Research)
- **Publication:** APLAS 2019 (17th Asian Symposium on Programming Languages and Systems)
- **Date:** December 1-4, 2019, Nusa Dua, Bali, Indonesia
- **PDF:** https://www.microsoft.com/en-us/research/uploads/prod/2019/06/mimalloc-tr-v1.pdf
- **DOI:** Available through Springer (Programming Languages and Systems series)

### Key Research Contributions
1. **Free List Sharding Architecture** - Novel approach to reduce contention in multi-threaded environments
2. **Locality Optimization** - Three page-local sharded free lists to increase memory locality
3. **Fast Path Optimization** - Highly-tuned allocate and free operations
4. **Security Integration** - Built-in protection mechanisms without sacrificing performance

### Performance Comparison Studies
- **Redis benchmarks** showing 7-14% improvements over tcmalloc/jemalloc
- **Multi-threaded server workload analysis**
- **Memory fragmentation studies** compared to other allocators
- **Cross-platform performance validation**

## Code Examples

### Basic Integration

```c
#include <mimalloc.h>
#include <stdio.h>

int main() {
    // Enable statistics collection
    mi_option_set(mi_option_show_stats, 1);
    
    // Standard allocation pattern
    void* p1 = mi_malloc(1024);
    void* p2 = mi_calloc(100, sizeof(int));
    void* p3 = mi_realloc(p1, 2048);
    
    mi_free(p2);
    mi_free(p3);
    
    // Print final statistics
    mi_stats_print(NULL);
    return 0;
}
```

### Statistics Collection

```c
#include <mimalloc.h>

typedef struct {
    size_t current_rss;
    size_t peak_rss;
    size_t current_commit;
    size_t peak_commit;
    size_t page_faults;
    size_t elapsed_ms;
} mimalloc_stats_t;

void collect_memory_stats(mimalloc_stats_t* stats) {
    size_t user_time, sys_time;
    
    // Merge thread-local statistics first
    mi_stats_merge();
    
    // Collect process information
    mi_process_info(
        &stats->elapsed_ms,
        &user_time,
        &sys_time,
        &stats->current_rss,
        &stats->peak_rss,
        &stats->current_commit,
        &stats->peak_commit,
        &stats->page_faults
    );
}
```

### Memory Tracking Setup

```c
// Development/debugging setup
void setup_mimalloc_debugging() {
    // Enable detailed statistics (debug builds only)
    mi_option_set(mi_option_show_stats, 1);
    mi_option_set(mi_option_verbose, 1);
    
    // Enable security features
    mi_option_set(mi_option_secure, 1);
    
    // Optional: Enable guard pages (high memory usage)
    #ifdef MI_GUARDED
    mi_option_set(mi_option_guarded, 1);
    #endif
    
    // Print options at startup
    mi_stats_print_options(NULL);
}
```

### Heap Dump Capabilities

```c
// Limited heap inspection (compared to jemalloc/tcmalloc)
void inspect_heap_state() {
    mi_stats_merge();  // Consolidate per-thread stats
    
    // Print detailed statistics (if available)
    mi_stats_print(NULL);
    
    // Manual tracking required for detailed leak detection
    // mimalloc focuses on performance over comprehensive profiling
}
```

## Configuration Options

### Build-Time Options

```cmake
# Basic build with statistics support
cmake -DMI_STATS=ON -DCMAKE_BUILD_TYPE=Release ..

# Debug build with extensive checking
cmake -DMI_DEBUG=ON -DMI_STATS=ON -DCMAKE_BUILD_TYPE=Debug ..

# Secure build with protection features
cmake -DMI_SECURE=ON -DMI_STATS=ON -DCMAKE_BUILD_TYPE=Release ..

# Guarded mode for buffer overflow detection
cmake -DMI_GUARDED=ON -DMI_DEBUG=ON -DCMAKE_BUILD_TYPE=Debug ..

# Valgrind support
cmake -DMI_TRACK_VALGRIND=ON -DCMAKE_BUILD_TYPE=Debug ..

# ETW tracing support (Windows)
cmake -DMI_TRACK_ETW=ON -DCMAKE_BUILD_TYPE=Release ..
```

### Runtime Environment Variables

```bash
# Statistics and monitoring
export MIMALLOC_SHOW_STATS=1        # Print stats at exit
export MIMALLOC_VERBOSE=1           # Detailed output
export MIMALLOC_STATS_INTERVAL=10   # Periodic stats (seconds)

# Memory management
export MIMALLOC_PAGE_RESET=0        # Don't reset pages (performance)
export MIMALLOC_LARGE_OS_PAGES=1    # Use large pages when possible
export MIMALLOC_EAGER_COMMIT=1      # Commit memory eagerly

# Security features
export MIMALLOC_SECURE=4            # Maximum security level
export MIMALLOC_DEBUG=1             # Enable debug checks

# Advanced tuning
export MIMALLOC_ARENA_EAGER_COMMIT=0   # Control arena behavior
export MIMALLOC_PURGE_DECOMMITS=1      # Aggressive memory return
```

### Debug and Secure Modes

```c
// Runtime configuration
void configure_mimalloc_runtime() {
    // Security: Enable double-free detection
    mi_option_set(mi_option_secure, 2);
    
    // Performance: Disable page reset for speed
    mi_option_set(mi_option_page_reset, 0);
    
    // Memory: Use large OS pages
    mi_option_set(mi_option_large_os_pages, 1);
    
    // Debugging: Show statistics
    mi_option_set(mi_option_show_stats, 1);
}
```

## Monitoring & Alerting

### Available Metrics

```go
// System-agent metrics collection
type MimallocMetrics struct {
    CurrentRSS     int64     `json:"current_rss"`
    PeakRSS        int64     `json:"peak_rss"`
    CurrentCommit  int64     `json:"current_commit"`
    PeakCommit     int64     `json:"peak_commit"`
    PageFaults     int64     `json:"page_faults"`
    ElapsedTime    int64     `json:"elapsed_ms"`
    Allocator      string    `json:"allocator"`
    Timestamp      time.Time `json:"timestamp"`
}

func collectMimallocMetrics() *MimallocMetrics {
    // C bindings for mi_process_info() and mi_stats_merge()
    return &MimallocMetrics{
        // ... populate from C API
        Allocator: "mimalloc",
        Timestamp: time.Now(),
    }
}
```

### Integration Approaches

```yaml
# Prometheus metrics example
- name: memory_allocator_rss_bytes
  description: "Current RSS memory usage by allocator"
  type: gauge
  labels: ["allocator", "process"]

- name: memory_allocator_commit_bytes
  description: "Current committed memory by allocator"
  type: gauge
  labels: ["allocator", "process"]

- name: memory_allocator_page_faults_total
  description: "Total page faults since process start"
  type: counter
  labels: ["allocator", "process"]
```

### Leak Detection Strategies

```bash
# Limited leak detection with mimalloc
# Recommendation: Use in combination with external tools

# 1. ETW tracing on Windows
cmake -DMI_TRACK_ETW=ON ..
# Analyze with WPA or TraceControl

# 2. Valgrind integration
cmake -DMI_TRACK_VALGRIND=ON ..
valgrind --tool=memcheck --leak-check=full ./your_app

# 3. AddressSanitizer support
export CFLAGS="-fsanitize=address"
export CXXFLAGS="-fsanitize=address" 
# mimalloc works with ASan for leak detection
```

### Multi-threaded Statistics Limitations

```c
// Important: mimalloc statistics challenges in multi-threaded apps
void handle_thread_local_stats() {
    // Problem: Thread-local stats not automatically merged
    // Solution: Call mi_stats_merge() periodically or at thread exit
    
    pthread_cleanup_push(thread_cleanup, NULL);
    // ... thread work ...
    mi_stats_merge();  // Merge before thread exits
    pthread_cleanup_pop(1);
}

// Alternative: Custom per-thread tracking
__thread size_t thread_allocations = 0;
__thread size_t thread_deallocations = 0;
```

## Comparison with Alternatives

### vs jemalloc: Performance vs Features

| Aspect | mimalloc | jemalloc |
|--------|----------|----------|
| **Performance** | ⭐⭐⭐⭐⭐ Fastest overall | ⭐⭐⭐⭐ Fast, memory-efficient |
| **Profiling** | ⭐⭐ Basic statistics | ⭐⭐⭐⭐⭐ Comprehensive profiling |
| **Leak Detection** | ⭐⭐ Limited, requires external tools | ⭐⭐⭐⭐ Built-in sampling |
| **Memory Overhead** | ⭐⭐⭐⭐ Similar to alternatives | ⭐⭐⭐⭐⭐ Excellent fragmentation control |
| **Production Readiness** | ⭐⭐⭐⭐⭐ Battle-tested at Microsoft | ⭐⭐⭐⭐⭐ Industry standard |
| **Security Features** | ⭐⭐⭐⭐ Built-in protections | ⭐⭐⭐ Basic protections |

**Best Use Cases for mimalloc:**
- Performance-critical applications where allocator overhead matters most
- Windows-primary environments (native ETW integration)
- Applications requiring minimal configuration and tuning
- Embedded systems with constrained resources

### vs tcmalloc: Simplicity vs Capabilities

| Aspect | mimalloc | tcmalloc |
|--------|----------|----------|
| **Thread Scalability** | ⭐⭐⭐⭐ Excellent via sharding | ⭐⭐⭐⭐ Good, per-CPU caches |
| **Configuration** | ⭐⭐⭐⭐⭐ Minimal tuning required | ⭐⭐⭐ Complex tuning options |
| **Profiling Tools** | ⭐⭐ Basic statistics | ⭐⭐⭐⭐ pprof integration |
| **Memory Analysis** | ⭐⭐ Limited heap inspection | ⭐⭐⭐⭐ Detailed heap profiling |
| **Large Pages** | ⭐⭐⭐⭐ Good support | ⭐⭐⭐⭐⭐ Sophisticated huge page handling |
| **Cross-platform** | ⭐⭐⭐⭐⭐ Windows, Linux, macOS | ⭐⭐⭐⭐ Primarily Linux-focused |

**Best Use Cases for mimalloc:**
- Applications prioritizing raw performance over detailed profiling
- Cross-platform deployments requiring consistent behavior
- Teams preferring simple configuration and deployment
- Scenarios where ~2% overhead matters significantly

### When to Choose Each Allocator

#### Choose mimalloc when:
- **Performance is paramount** and 2% overhead savings matter
- **Cross-platform consistency** is required (Windows/Linux/macOS)
- **Simple deployment** and minimal configuration are priorities
- **Security features** like double-free detection are needed
- **Microsoft ecosystem** integration is beneficial

#### Choose jemalloc when:
- **Memory leak detection** and profiling are critical requirements  
- **Memory fragmentation** is a significant concern
- **Detailed statistics** and heap analysis are needed
- **Production memory debugging** is required with minimal overhead
- **Statistical sampling** approaches are preferred

#### Choose tcmalloc when:
- **Complex heap profiling** with pprof integration is needed
- **Large page optimization** and TLB performance are critical
- **Google ecosystem** integration is required
- **Detailed memory analysis** and debugging tools are priorities
- **Dynamic thread creation/destruction** patterns are common

### Performance Summary

Based on production benchmarks:
- **mimalloc**: ~2% overhead, consistently fastest across workloads
- **jemalloc**: ~4% overhead with profiling, best memory efficiency
- **tcmalloc**: ~4-10% overhead depending on configuration, best tooling

For memory leak detection specifically, mimalloc requires external tooling (Valgrind, ASan, ETW) while jemalloc and tcmalloc provide built-in capabilities with higher overhead.

## See Also

- [jemalloc Profiling](jemalloc-profiling.md) - Comprehensive profiling alternative
- [tcmalloc Profiling](tcmalloc-profiling.md) - Google's profiling allocator
- [BCC Memleak Tools](bcc-memleak-full.md) - eBPF-based leak detection
- [Hardware PMC Analysis](hardware-pmc.md) - Hardware counter approaches

## References

1. Leijen, D., Zorn, B., & de Moura, L. (2019). *mimalloc: Free List Sharding in Action*. APLAS 2019.
2. Microsoft Research mimalloc technical report: https://www.microsoft.com/en-us/research/uploads/prod/2019/06/mimalloc-tr-v1.pdf
3. mimalloc GitHub repository: https://github.com/microsoft/mimalloc
4. Microsoft Research publication page: https://www.microsoft.com/en-us/research/publication/mimalloc-free-list-sharding-in-action/