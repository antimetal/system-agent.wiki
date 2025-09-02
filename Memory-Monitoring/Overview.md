# Memory Growth Monitoring System

> ⚠️ **DRAFT/WIP**: This documentation describes features currently in development on the `mem_monitor` branch. These features are not yet available in the main branch.
>
> **Status**: Implementation in progress  
> **Target Branch**: `mem_monitor`  
> **Expected Merge**: TBD

## Overview

The Antimetal Agent's Memory Growth Monitoring system is an advanced eBPF-based solution for detecting memory leaks in production environments before they cause OOM kills. The system employs three complementary detection algorithms that analyze process memory behavior with <0.1% CPU overhead.

## Quick Links

- [[Whitepaper|Memory-Monitoring/Whitepaper-Full]] - Executive overview and Linear Regression deep dive
- [[Implementation Guide]] - Build and deployment instructions
- [[Testing Methodology]] - Validation procedures and test suite

## System Architecture

The monitoring system consists of three independent eBPF programs that attach to the `kmem:rss_stat` tracepoint:

### 1. [[Linear Regression Detector]]

- Statistical trend analysis using in-kernel linear regression
- MB-resolution storage with event coalescing
- Ideal for detecting slow, steady memory leaks

### 2. [[RSS Ratio Detector]]  

- Analyzes memory composition (anonymous vs file-backed)
- Distinguishes heap leaks from normal cache growth
- Tracks growth rates by memory type

### 3. [[Threshold Detector]]

- Implements scientifically-backed heuristics from industry research
- Monitors VSZ/RSS divergence, monotonic growth, and page fault rates
- Provides high-confidence detection with weighted scoring

## Key Features

| Feature | Description |
|---------|------------|
| **Low Overhead** | <0.1% CPU usage across all detectors |
| **Early Warning** | 2-10 minute advance notice before OOM |
| **Multiple Signals** | Three independent validation methods |
| **In-Kernel Analysis** | Zero network overhead for detection |
| **Production Ready** | Based on stable kernel APIs (5.8+) |

## Detection Capabilities

| Leak Type | Linear Regression | RSS Ratio | Threshold | Combined |
|-----------|------------------|-----------|-----------|----------|
| Slow steady leak | ✅ Excellent | ✅ Good | ✅ Good | ✅ Excellent |
| Fast leak | ✅ Good | ✅ Good | ✅ Excellent | ✅ Excellent |
| Heap fragmentation | ❌ Poor | ✅ Good | ✅ Excellent | ✅ Excellent |
| Memory spike | ❌ Poor | ✅ Good | ✅ Good | ✅ Good |
| Cache growth | ✅ Filters well | ✅ Excellent | ✅ Good | ✅ Excellent |

## Development Status

### Completed ✅

- [x] eBPF detector implementations (3 programs)
- [x] Test simulators for validation
- [x] Documentation and architecture design

### In Progress 🚧

- [ ] Go collector implementation
- [ ] Integration with intake service
- [ ] Kubernetes deployment manifests

### Planned 📋

- [ ] Container ID extraction from cgroups
- [ ] Pod-level aggregation
- [ ] Machine learning enhancements

## Related Pages

- [[Implementation Guide]] - Build and deployment instructions
- [[Testing Methodology]] - Validation procedures and test simulators
- [[Troubleshooting]] - Common issues and solutions
- Detector Deep Dives:
  - [[Linear Regression Detector]]
  - [[RSS Ratio Detector]]
  - [[Threshold Detector]]

## Contributing

This feature is being developed on the `mem_monitor` branch. To contribute:

1. Check out the branch: `git checkout mem_monitor`
2. Review the implementation in `ebpf/src/memgrowth*.bpf.c`
3. Test using simulators in `test/memory-leak-simulators/`
4. Submit PRs against the `mem_monitor` branch

## Questions?

For questions about this WIP feature, please:

- Open an issue with the `[WIP] Memory Monitor` prefix
- Tag @jra3 for review
- Reference this wiki page for context

---
*Last updated: 2025-01-19 | Branch: `mem_monitor` | Status: DRAFT*
