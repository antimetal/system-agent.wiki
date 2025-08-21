# Memory Leak Detection Technologies Documentation

This directory contains comprehensive documentation for 23 different memory leak detection technologies, each with detailed implementation plans for system-agent integration, production examples, and academic references.

## Quick Navigation

### 🟢 Production-Ready (Low Overhead)
- [[page-fault-tracing]] - <1% overhead, eBPF-based page fault monitoring
- [[psi-metrics]] - 0% overhead, Pressure Stall Information monitoring
- [[brk-mmap-tracing]] - <1% overhead, system call tracing
- [[jemalloc-profiling]] - ~4% overhead, statistical sampling profiler
- [[tcmalloc-profiling]] - ~5% overhead, Google's allocator profiler
- [[mimalloc-profiling]] - ~2% overhead, Microsoft's lightweight allocator
- [[hardware-pmc]] - 0% overhead, CPU performance counters

### 🟡 Production-Limited (Moderate Overhead)
- [[swat-statistical]] - <5% overhead, Microsoft's stale object detection
- [[precog-ml]] - ~1% overhead, machine learning detection
- [[bcc-memleak-sampled]] - 10-30% overhead, sampled eBPF tracing
- [[bytehound]] - ~20% overhead, Rust-based complete tracking
- [[time-series-analysis]] - 0-5% overhead, statistical analysis

### 🔴 Development-Only (High Overhead)
- [[valgrind-massif]] - 2000% overhead, comprehensive heap profiling
- [[heaptrack]] - 50-100% overhead, heap memory profiler
- [[asan]] - 200-300% overhead, AddressSanitizer
- [[lsan]] - 150-200% overhead, LeakSanitizer
- [[bcc-memleak-full]] - 30-400% overhead, complete malloc/free tracing

### 🔬 Research Prototypes
- [[leakguard]] - 5-10% overhead, zero false positives
- [[gencount]] - 5-15% overhead, age distribution analysis
- [[sleigh]] - 10-20% overhead, stale object detection

### ☁️ Platform-Specific
- [[parca]] - Kubernetes continuous profiling platform
- [[pixie]] - Kubernetes-native observability
- [[pyroscope]] - Multi-language continuous profiling

## Technology Categories

### By Detection Method

**Direct Allocation Tracking:**
- BCC memleak (full and sampled)
- ByteHound
- Valgrind/Massif
- Heaptrack
- ASAN/LSAN

**Statistical Profiling:**
- jemalloc
- tcmalloc
- mimalloc
- SWAT

**Indirect Signals:**
- Page fault tracing
- PSI metrics
- Hardware PMCs
- brk/mmap tracing

**Pattern Analysis:**
- Time series analysis
- Precog ML
- LeakGuard
- GenCount
- Sleigh

### By Deployment Model

**Always-On Monitoring:**
- PSI + Metrics
- Page fault tracing
- Hardware PMCs
- brk/mmap tracing

**Triggered Profiling:**
- jemalloc/tcmalloc
- BCC memleak (sampled)
- ByteHound

**Continuous Profiling Platforms:**
- Parca
- Pixie
- Pyroscope

**Development/CI Only:**
- Valgrind
- ASAN/LSAN
- Heaptrack

## Three-Layer Detection Strategy

Based on the research, the optimal approach combines multiple technologies:

### Layer 1: Continuous Monitoring (Always On)
- **Primary:** [[psi-metrics]] + [[page-fault-tracing]]
- **Overhead:** <1%
- **Purpose:** Early warning and anomaly detection

### Layer 2: Triggered Investigation (On Anomaly)
- **Primary:** [[jemalloc-profiling]] or [[tcmalloc-profiling]]
- **Overhead:** 4-5%
- **Duration:** 5-10 minutes
- **Purpose:** Identify leak sources with stack traces

### Layer 3: Deep Analysis (Critical Issues)
- **Primary:** [[bytehound]] or [[bcc-memleak-sampled]]
- **Overhead:** 20-30%
- **Duration:** Brief periods
- **Purpose:** Complete tracking for root cause analysis

## Selection Guide

### For Different Scenarios

| If you need... | Use this technology | Why |
|----------------|---------------------|-----|
| Zero overhead monitoring | [[hardware-pmc]] or [[psi-metrics]] | Hardware-native or kernel tracking |
| Production profiling | [[jemalloc-profiling]] | Best overhead/accuracy trade-off |
| Kubernetes monitoring | [[pixie]] or [[parca]] | Native K8s integration |
| Development debugging | [[valgrind-massif]] | Most comprehensive |
| Quick leak check | [[page-fault-tracing]] | Low overhead, good signals |
| Statistical analysis | [[swat-statistical]] | Proven at Microsoft |
| Complete tracking | [[bytehound]] | 100% allocation coverage |

### Performance vs Accuracy Trade-offs

```
High Accuracy, High Overhead:
  Valgrind > ASAN/LSAN > Heaptrack > ByteHound > BCC full

Balanced (Production-suitable):
  jemalloc ≈ tcmalloc > SWAT > Parca/Pixie > BCC sampled

Low Overhead, Lower Accuracy:
  Hardware PMCs ≈ PSI < Page faults < brk/mmap < Time series
```

## Implementation Status

| Status | Count | Technologies |
|--------|-------|-------------|
| ✅ Production Ready | 10 | PSI, Page faults, jemalloc, tcmalloc, mimalloc, PMCs, SWAT, brk/mmap, Time series, Continuous platforms |
| ⚠️ Limited Production | 6 | BCC sampled, ByteHound, Precog, Research prototypes |
| ❌ Development Only | 7 | Valgrind, Heaptrack, ASAN, LSAN, BCC full |

## Key Findings

1. **Page fault tracing is underutilized** - Provides excellent signals at <1% overhead
2. **Modern allocators are production-ready** - jemalloc/tcmalloc's 4-5% overhead is acceptable
3. **Hardware PMCs offer zero overhead** - But require expertise to interpret
4. **Statistical approaches work** - SWAT proves <5% overhead is achievable
5. **Layered approach is optimal** - No single tool solves all cases

## References

- [[memory-leak-detection-comparison-matrix]] - Complete comparison matrix
- [[memory-leak-detection-findings-summary]] - Research findings summary
- [[PMC-research-papers-bibliography]] - Academic papers and references

## Contributing

When adding new technologies:
1. Follow the established document template
2. Include production examples where available
3. Provide implementation code for system-agent
4. Add academic references and benchmarks
5. Update this index and the comparison matrix