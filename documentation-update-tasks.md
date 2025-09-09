# System Agent Wiki Documentation Update Tasks

This file contains detailed prompts for updating the System Agent documentation wiki based on recent commits to the main repository (as of commit d2cbcd2).

## High Priority Updates

### 1. OpenTelemetry Integration Documentation

**Task**: Create comprehensive OpenTelemetry documentation covering the new metrics export functionality.

**Detailed Prompt**:
```
Create a new documentation page "OpenTelemetry-Integration.md" that covers:

1. Overview of OTEL integration in System Agent
2. Architecture section explaining:
   - MetricsRouter (formerly MetricsBus) and its direct method call pattern
   - OTEL Consumer implementation with ring buffer
   - Transformer that converts performance metrics to OTEL format
   - Debug consumer for development

3. Configuration section documenting ALL environment variables:
   - OTEL_EXPORTER_OTLP_ENDPOINT (default, format, examples)
   - OTEL_EXPORTER_OTLP_HEADERS (authentication headers)
   - OTEL_EXPORTER_OTLP_INSECURE (TLS configuration)
   - OTEL_EXPORTER_OTLP_COMPRESSION (gzip support)
   - OTEL_SERVICE_NAME (how it's set)
   - OTEL_SERVICE_VERSION (version tracking)
   - The --enable-otel flag for feature toggle

4. Deployment section showing:
   - How to deploy OpenTelemetry Collector alongside System Agent
   - Reference config/opentelemetry/collector.yaml configuration
   - Example collector_configmap.yaml for the OTEL collector
   - Integration with existing monitoring stacks

5. Metrics Export section detailing:
   - Which metrics are exported (all performance collectors)
   - OTLP format and protocol (gRPC)
   - Batching behavior (ExportBatchSize: 100)
   - Buffer management (ring buffer with 1000 capacity)
   - Drop policy (oldest events dropped when buffer full)

6. Development and Debugging:
   - Using the debug consumer for local testing
   - How to enable JSON output for metrics
   - Troubleshooting connection issues
   - Monitoring export performance

7. Code examples showing:
   - Custom consumer implementation
   - Metric transformation examples
   - Integration with existing OTEL collectors

Reference source files:
- internal/metrics/consumers/otel/* (all files)
- internal/metrics/router.go
- internal/metrics/consumers/debug/*
- config/opentelemetry/*
- cmd/main.go (OTEL initialization)
```

### 2. Hardware Graph Builder Updates

**Task**: Update Hardware-Graph.md with container discovery and platform-specific implementations.

**Detailed Prompt**:
```
Update the existing Hardware-Graph.md documentation to include:

1. New Container Discovery section covering:
   - internal/containers/graph/builder.go implementation
   - Container node types and relationships
   - Cgroup hierarchy mapping to container relationships
   - Integration with Kubernetes pod/container model
   - The 318-line builder implementation for container graphs

2. Platform-Specific Machine ID section documenting:
   - Machine ID discovery logic (pkg/host/machine_id.go)
   - Fallback chain: /etc/machine-id → /var/lib/dbus/machine-id
   - System UUID from /sys/class/dmi/id/product_uuid
   - Mock implementations for non-Linux platforms (system_other.go)
   - Environment variables: HOST_ETC, HOST_VAR, HOST_SYS

3. Container Graph Nodes section detailing:
   - Node types defined in internal/containers/graph/nodes.go
   - Container resource representation
   - Pod resource representation
   - Namespace scoping

4. Container Relationships section covering:
   - Relationship types in internal/containers/graph/relationships.go
   - Pod-to-Container relationships
   - Container-to-Process relationships
   - Namespace hierarchies

5. Hardware Manager Updates:
   - LeaderElectionRunnable implementation (NeedLeaderElection() returns false)
   - UpdateResource usage for upserts
   - Integration with performance collectors for hardware info

6. Testing Strategies:
   - Benchmark tests (manager_bench_test.go)
   - Cross-platform testing considerations
   - Mock data generation for non-Linux systems

Include code examples from:
- internal/containers/graph/builder.go
- internal/containers/graph/nodes.go
- internal/containers/graph/relationships.go
- pkg/host/machine_id.go
- internal/hardware/graph/system_linux.go
- internal/hardware/graph/system_other.go
```

### 3. Performance Collectors Refactoring

**Task**: Update all collector documentation for pointer type standardization and new architecture.

**Detailed Prompt**:
```
Update the following collector documentation pages to reflect pointer type changes:

For EACH of these files:
- Network-Collector.md
- Disk-Info-Collector.md  
- Network-Info-Collector.md

Add/Update sections:

1. Return Type Changes section:
   - Document that collectors now return pointer slices ([]*Type instead of []Type)
   - Explain performance benefits (zero-copy broadcasting, reduced memory allocation)
   - Show example: []NetworkStats → []*NetworkStats

2. API Consistency section showing:
   - All collectors now follow same pattern as CPU, Memory, Process collectors
   - Consistent pointer usage across the codebase
   - How this enables efficient multi-consumer patterns

3. Update code examples to show pointer returns:
   - Fix all Collect() method signatures
   - Update any processing code that expects values
   - Show proper nil checking patterns

Also create/update Process-Collector.md to document:
- New process collector implementation
- Integration with container discovery
- CPU affinity tracking via cpulist.go
- The new cpulist parsing functionality (pkg/performance/cpulist.go)

Update Performance-Manager.md to include:
- New CollectAllMetrics() method
- Channel multiplexing for multiple consumers
- Integration with OTEL export
- Collector registration via blank imports
- The continuous_collector.go implementation (260 lines)

Reference updated files:
- pkg/performance/collectors/network.go
- pkg/performance/collectors/disk_info.go
- pkg/performance/collectors/network_info.go
- pkg/performance/collectors/process.go
- pkg/performance/manager.go
- pkg/performance/continuous_collector.go
- pkg/performance/cpulist.go
```

### 4. Configuration Reference Update

**Task**: Comprehensive update to Configuration.md for OTEL and environment variables.

**Detailed Prompt**:
```
Update Configuration.md with:

1. New Environment Variables section with complete table:
   | Variable | Description | Default | Example |
   |----------|-------------|---------|---------|
   | OTEL_EXPORTER_OTLP_ENDPOINT | OTLP receiver endpoint | localhost:4317 | otel-collector.monitoring:4317 |
   | OTEL_EXPORTER_OTLP_HEADERS | Auth headers | - | "api-key=secret" |
   | OTEL_EXPORTER_OTLP_INSECURE | Disable TLS | false | true |
   | OTEL_EXPORTER_OTLP_COMPRESSION | Enable gzip | - | gzip |
   | OTEL_SERVICE_NAME | Service identifier | system-agent | antimetal-agent |
   | OTEL_SERVICE_VERSION | Version string | (from build) | v2.1.0 |
   | HOST_ETC | Host /etc mount path | /etc | /host/etc |
   | HOST_VAR | Host /var mount path | /var | /host/var |
   | HOST_SYS | Host /sys mount path | /sys | /host/sys |

2. Command-Line Flags section updating:
   - Remove deprecated OTEL flags (--otel-endpoint, --otel-insecure, etc.)
   - Document --enable-otel as the only OTEL-related flag
   - Explain migration from flags to environment variables

3. Deployment Configuration showing:
   - Complete agent.yaml with all volume mounts
   - DaemonSet configuration for multi-node deployments
   - Resource limits and requests
   - Security contexts and capabilities

4. Test Cluster Configuration:
   - KIND cluster setup (config/cluster.yaml)
   - Multi-node test configurations
   - Test workloads (cpu-pinned-workload.yaml, init-container-workload.yaml)
   - Cgroup test workloads

Reference configuration files:
- config/agent/agent.yaml
- config/opentelemetry/collector.yaml
- config/cluster.yaml
- config/test/workloads/*
- config/kind-topology-cluster.yaml (160 lines)
```

## Medium Priority Updates

### 5. Intake Worker and Resource Store

**Task**: Update Intake-Worker.md with new subscription patterns and filtering.

**Detailed Prompt**:
```
Update Intake-Worker.md to document:

1. Enhanced Subscribe Method:
   - Package prefix matching (e.g., antimetal.foo.v1 matches all types in package)
   - Hierarchical filtering (antimetal.v1 matches entire package tree)
   - Exact type matching (antimetal.foo.v1.Bar for specific type)
   - Empty string wildcards for any kind/type

2. Leader Election Changes:
   - K8S resources now published only by leader
   - System resources published by all nodes
   - How to implement LeaderElectionRunnable interface

3. Resource Filtering Examples:
   - Show code examples from pkg/resource/store/store.go
   - Demonstrate Subscribe() with multiple typeDefs
   - Explain longest prefix matching algorithm

4. Removal of WithProviderFilter:
   - Document why it was removed (only worked for Resources, not Relationships)
   - Show new type-based filtering approach
   - Migration guide for existing code

Reference implementation:
- pkg/resource/store/store.go (Subscribe method)
- internal/intake/worker.go
- cmd/main.go (worker initialization)
```

### 6. Breaking API Changes

**Task**: Create Migration-Guide-v2.md for breaking changes.

**Detailed Prompt**:
```
Create a new Migration-Guide-v2.md documenting all breaking changes:

1. Consumer Interface Changes:
   - Old: Start(events <-chan MetricEvent)
   - New: HandleEvent(event MetricEvent) + Start(ctx context.Context)
   - Migration example showing conversion from channel to direct calls
   - Explanation of why this change improves performance

2. Collector Return Types:
   - List all affected collectors and their type changes
   - Show before/after code examples
   - Explain how to update consumer code

3. Configuration Migration:
   - Table mapping old flags to new environment variables
   - Shell script example for migration
   - Docker/Kubernetes deployment updates needed

4. Resource Store Subscribe:
   - Old vs new Subscribe signatures
   - How to update existing subscriptions
   - Package prefix matching behavior

5. Hardware Graph Types:
   - Kinds now must be Resource or Relationship only
   - How to update custom graph builders

Include migration code examples and common pitfalls.
```

### 7. Development and Testing Documentation

**Task**: Update Development-Setup.md and Testing.md.

**Detailed Prompt**:
```
Update Development-Setup.md to include:

1. Code Style Guidelines:
   - Go formatting standards (reference CLAUDE.md additions)
   - C/C++/eBPF formatting with clang-format
   - License header requirements (tools/license_check/license_header.txt)

2. KIND Cluster Setup:
   - How to use 'make cluster' for multi-node testing
   - Test workload deployment
   - OpenTelemetry collector integration in test environment

3. New Testing Patterns:
   - Container discovery testing with KIND
   - CPU affinity testing with pinned workloads
   - Init container workload testing
   - Benchmark tests for container manager

Update Testing.md to cover:

1. Test Infrastructure:
   - KIND topology cluster (160-line configuration)
   - Multi-node test scenarios
   - Resource collection validation

2. Performance Testing:
   - Container manager benchmarks (235 lines)
   - Ring buffer performance tests
   - Collector throughput testing

3. Cross-Platform Testing:
   - Mock implementations for macOS development
   - Platform-specific test files (*_test.go vs *_unit_test.go)
   - Machine ID mocking strategies

Reference test files:
- internal/containers/manager_test.go (420 lines)
- internal/containers/manager_bench_test.go (235 lines)
- pkg/host/machine_id_test.go (238 lines)
- config/kind-topology-cluster.yaml
```

## Documentation Structure Updates

### 8. Navigation and Cross-References

**Task**: Update Home.md and cross-references throughout wiki.

**Detailed Prompt**:
```
Update Home.md to add:

1. New Sections:
   - "Metrics Export" section with OpenTelemetry Integration link
   - "Container Monitoring" subsection under Architecture
   - "Migration Guides" section for breaking changes

2. Updated Architecture Overview:
   - Add OTEL metrics pipeline to the architecture diagram
   - Show container discovery in the data flow
   - Update component list with new managers

3. Quick Start Guide updates:
   - Include OTEL configuration in deployment steps
   - Add KIND cluster setup for testing
   - Reference new environment variables

Then update cross-references in ALL related pages to ensure bidirectional linking:
- Link Performance Collectors to OTEL Integration
- Link Hardware Graph to Container Discovery
- Link Configuration to Migration Guide
- Add "Related" sections to all new pages
```

## Validation Tasks

### 9. Code Link Updates

**Task**: Update all code permalinks to use latest commit hash.

**Detailed Prompt**:
```
Run the code link checker and update all source code references:

1. Get latest commit hash from system-agent repo
2. Update ALL GitHub links to use commit d2cbcd2 (or latest)
3. Verify line numbers still match the referenced code
4. Update any code examples that have changed

Use: npm run check:code-links to identify outdated links
Then systematically update each link with correct commit and line numbers
```

### 10. Link and Format Validation

**Task**: Run all documentation validation tools and fix issues.

**Detailed Prompt**:
```
Execute comprehensive validation:

1. Run npm run check:all
2. Fix any broken internal wiki links (remove .md extensions)
3. Resolve markdown formatting issues with npm run lint:markdown:fix
4. Validate all Mermaid diagrams with npm run check:mermaid
5. Check for orphaned pages with npm run analyze:structure
6. Ensure all new pages are linked from Home.md
7. Verify external links are accessible

Address each issue systematically and document any false positives.
```

## Research Archive Addition

### 11. OTEL Research Documentation

**Task**: Add OpenTelemetry research to Research-Archive.md.

**Detailed Prompt**:
```
Add to Research-Archive.md:

1. OpenTelemetry Architecture Decisions:
   - Why direct method calls over channels
   - Ring buffer vs channel buffering analysis
   - Drop policy considerations (why oldest-drop was chosen)
   - Performance benchmarks that influenced design

2. Alternative Approaches Considered:
   - Other metrics export protocols evaluated
   - Why OTLP gRPC was chosen over HTTP
   - Consumer pattern alternatives

3. Future Considerations:
   - Potential for Prometheus remote write
   - Direct InfluxDB export
   - Custom metric aggregation
```

## Execution Order

1. Start with High Priority items 1-4 (critical new features)
2. Continue with Medium Priority items 5-7 (breaking changes)
3. Complete Structure Updates 8 (navigation)
4. Run Validation Tasks 9-10 (quality assurance)
5. Finish with Research Archive 11 (knowledge preservation)

## Notes

- Each task should reference specific commit: d2cbcd2 or later
- Include code examples with proper permalinks
- Maintain consistent formatting and structure
- Test all internal links after updates
- Keep tracking in Linear/GitHub issues for progress