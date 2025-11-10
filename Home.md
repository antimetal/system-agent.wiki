# Antimetal System Agent Wiki

Welcome to the Antimetal System Agent documentation! This wiki provides comprehensive information for integrators and developers working with the system agent.

## 🚀 Quick Links

- [Getting Started](Getting-Started) - Quick setup guide
- [Architecture Overview](Architecture-Overview) - System design and components

## 📚 Documentation Structure

### Architecture

- [Architecture Overview](Architecture-Overview) - High-level system design
- [Component Diagram](Component-Diagram) - Visual architecture representation
- [Data Flow](Data-Flow) - How data moves through the system
- [Metrics Pipeline Architecture](Metrics-Pipeline-Architecture) - Event routing and metric processing pipeline
- [Hardware Discovery](Hardware-Discovery) - Hardware graph topology
- [Container Graph Architecture](Container-Graph-Architecture) - Container and process graph system
- [Runtime Discovery](Runtime-Discovery) - Container and process graph topology
- [Container Manager](Container-Manager) - Container runtime coordination
- [Performance Manager](Performance-Manager) - Performance data collection orchestration
- [Configuration Management](Configuration-Management) - System configuration architecture
- [Collection Bus](Architecture-Collection-Bus-PROPOSAL) 📝 - Proposed collection coordination (Proposal)

### Core Components

- [Kubernetes Controller](Kubernetes-Controller) - K8s resource monitoring
- [Performance Monitoring](Performance-Monitoring) - System metrics collection
- [Resource Store](Resource-Store) - BadgerDB storage layer
- [Antimetal APIs](https://github.com/antimetal/apis) - gRPC protocols and message definitions
- [Cloud Providers](Cloud-Providers) - AWS, GKE, AKS abstractions

### Performance Collectors

#### System Metrics

- [CPU Collector](CPU-Collector) - CPU usage and time distribution
- [Memory Collector](Memory-Collector) - Memory usage, buffers, cache
- [Load Collector](Load-Collector) - System load averages
- [Network Collector](Network-Collector) - Interface statistics
- [Disk Collector](Disk-Collector) - Disk I/O statistics
- [TCP Collector](TCP-Collector) - TCP connection states
- [Process Collector](Process-Collector) - Per-process metrics
- [Kernel Collector](Kernel-Collector) - Kernel messages and events

#### Hardware Information

- [CPU Info Collector](CPU-Info-Collector) - CPU hardware details
- [Memory Info Collector](Memory-Info-Collector) - Memory hardware configuration
- [Disk Info Collector](Disk-Info-Collector) - Disk hardware details
- [Network Info Collector](Network-Info-Collector) - Network interface hardware
- [NUMA Collector](NUMA-Collector) - NUMA topology and statistics

#### Container Metrics

- [Container Monitoring Guide](Container-Monitoring) - Comprehensive container monitoring guide
- [Container Runtime Discovery](Container-Runtime-Discovery) - Multi-runtime container detection and mapping
- [Cgroup Collectors](Cgroup) - Container-level resource monitoring
  - [CPU Collector](Cgroup/CPU-Collector) - Container CPU metrics
  - [Memory Collector](Cgroup/Memory-Collector) - Container memory metrics

#### eBPF Collectors

- [Profiler Collector](Profiler-Collector) - CPU profiling with hardware PMU and software events
- [Execsnoop Collector](Execsnoop-Collector) - Process execution tracking
- [Profiling Overview](Profiling-Overview) - Function-level CPU profiling concepts and architecture

#### Profiling

- [Profiling Consumers](Profiling-Consumers) - Multi-consumer profiling pipeline architecture
- [Datadog Profiling Integration](Datadog-Profiling-Integration) - Native Datadog Continuous Profiler support
- [OTLP Profiling Consumer](OTLP-Profiling-Consumer) - Export profiles to OpenTelemetry backends
- [PerfData Consumer](PerfData-Consumer) - Generate perf.data files for local analysis
- [ProfileCollectionConfig](ProfileCollectionConfig) - Configure profiling via YAML/JSON files

#### Advanced Monitoring

- [Memory Monitoring](Memory-Monitoring) - Memory pressure detection and analysis

### Metrics Pipeline

- [Metrics Pipeline Architecture](Metrics-Pipeline-Architecture) - Event-driven metrics export architecture
- [OpenTelemetry Integration](OpenTelemetry-Integration) - OTLP gRPC export configuration and usage
- [OTEL Metrics Catalog](OTEL-Metrics-Catalog) - Complete reference of all exported OpenTelemetry metrics

### Integration

- [Getting Started](Getting-Started) - Quick start guide
- [Integration Guide](Integration-Guide) - Complete integration guide for infrastructure and monitoring
- [Configuration Guide](Configuration-Guide) - All configuration options
- [Environment Configuration](Environment-Configuration) - Environment variables and host path configuration
- [Custom Collectors](Custom-Collectors) - Build your own collectors
- [Cloud Providers](Cloud-Providers) - Multi-cloud support and provider abstractions
- [OpenTelemetry Integration](OpenTelemetry-Integration) - Export metrics to OpenTelemetry Collector

### API Reference

- [gRPC API](gRPC-API) - Intake service protocol
- [Resource Types](Resource-Types) - Data models and schemas
- [Performance Metrics](Performance-Metrics) - Available metrics

### Deployment & Operations

- [Deployment Modes](Deployment-Modes) - Kubernetes and standalone deployment options
- [Kubernetes Deployment](Kubernetes-Deployment) - Deploy to K8s
- [Configuration Options](Configuration-Options) - Runtime configuration
- [Security Considerations](Security-Considerations) - Security best practices

### Development & Testing

- [Hardware Development Guide](Hardware-Development-Guide) - Extend hardware discovery
- [eBPF Development](eBPF-Development) - eBPF programming guide
- [Hardware Testing Guide](Hardware-Testing-Guide) - Testing hardware collectors
- [Kernel Testing Guide](Kernel-Testing-Guide) - Testing across kernel versions
- [Local CI Testing](Local-CI-Testing) - Test GitHub Actions locally
- [Performance Analysis Methods](Performance-Analysis-Methods) - USE Method catalog

### Support

- [Troubleshooting](Troubleshooting) - Common issues and solutions
- [FAQ](FAQ) - Frequently asked questions
- [Contributing](Contributing) - How to contribute

### Documentation

- [Documentation Tools](README-DOCS) - Wiki maintenance and quality tools
- [Documentation Status](DOCUMENTATION-STATUS) - Current documentation health
- [Documentation Update Needed](DOCUMENTATION-UPDATE-NEEDED) - Tracking document for wiki issues and inaccuracies

## 🎯 What is the Antimetal System Agent?

The Antimetal System Agent is a sophisticated monitoring agent that bridges your infrastructure with the Antimetal platform. It supports both Kubernetes clusters and standalone Linux environments, providing:

- **Real-time Kubernetes resource monitoring** - Tracks pods, nodes, deployments, and more (Kubernetes mode)
- **Comprehensive performance monitoring** - CPU, memory, network, disk metrics (all modes)
- **OpenTelemetry metrics export** - Native OTLP gRPC support for modern observability stacks
- **Multi-cloud support** - Works with EKS, GKE, AKS, and local clusters
- **Efficient data streaming** - Batched gRPC uploads with automatic recovery
- **Extensible architecture** - Add custom collectors and providers

## 🛠️ Key Features

### For Operators

- Zero-downtime deployment with leader election
- Minimal resource footprint
- Automatic recovery from failures
- Comprehensive observability with OpenTelemetry integration

### For Developers

- Clean interfaces for extensions
- Well-documented APIs
- Example implementations
- Active development community

### For Integrators

- Standard gRPC protocols
- Protobuf message definitions
- Event-driven architecture
- Cloud-agnostic design

## 📊 System Requirements

- **Kubernetes**: 1.19+
- **Architecture**: linux/amd64 or linux/arm64
- **Memory**: 256MB minimum
- **Permissions**: Read access to Kubernetes resources

## 🚦 Getting Help

- **Issues**: [GitHub Issues](https://github.com/antimetal/system-agent/issues)
- **Discussions**: [GitHub Discussions](https://github.com/antimetal/system-agent/discussions)
- **Security**: security@antimetal.com

## 📚 Research & Future Work

- [Research Archive](Research-Archive) - Deep technical research on memory profiling, leak detection, and other technologies for future features

---

*Last updated: July 2025*
