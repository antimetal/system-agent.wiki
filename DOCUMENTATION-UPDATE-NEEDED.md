# System Agent Wiki Documentation Update Report

Generated: 2025-08-25

This report identifies all discrepancies between the wiki documentation and the actual system-agent codebase implementation.

## Critical Priority Updates

### 1. API-Reference.md - COMPLETE REWRITE NEEDED

**Severity:** Critical - 80% incorrect

#### Issues Found

- Documents a REST API that doesn't exist (system has no REST endpoints)
- Wrong gRPC service definition (shows 3 methods, actually has 1)
- Missing `AgentManagementService` for configuration management
- Describes platform API instead of agent-side streaming

#### Actual Implementation

```protobuf
service IntakeService {
  rpc Delta(stream DeltaRequest) returns (DeltaResponse);
}

service AgentManagementService {
  rpc WatchConfig(stream WatchConfigRequest) returns (stream WatchConfigResponse);
}
```

#### Required Changes

- Remove entire REST API section
- Replace gRPC service definitions with actual ones
- Document DeltaRequest/DeltaResponse structures
- Add AgentManagementService documentation
- Fix authentication to show bearer token format

---

### 2. Configuration-Guide.md - MAJOR REWRITE NEEDED

**Severity:** Critical - Fundamental misalignment

#### Issues Found

- Documents YAML configuration files that don't exist
- Shows wrong environment variable pattern (ANTIMETAL_* not used)
- Missing many actual CLI flags
- Wrong flag names (--intake-endpoint should be --intake-address)

#### Actual Implementation

- Configuration via CLI flags only
- No YAML file support
- Uses HOST_PROC, HOST_SYS, HOST_DEV, NODE_NAME env vars only

#### Required Changes

- Remove all YAML configuration examples
- Document actual CLI flags from --help output
- Fix environment variables section
- Add missing flags: --hardware-update-interval, --max-stream-age, --pprof-address
- Add EKS-specific provider flags

---

### 3. gRPC-API.md - FUNDAMENTAL CORRECTIONS NEEDED

**Severity:** Critical - Core concepts wrong

#### Issues Found

- Shows bidirectional streaming, actually client streaming
- Wrong method name (StreamDeltas vs Delta)
- Missing TTL and heartbeat concepts
- Wrong message structures (DeltaBatch vs DeltaRequest)
- No HealthCheck method exists

#### Required Changes

- Fix service definition to show client streaming
- Document Object model instead of Resource model
- Add TTL and delta versioning concepts
- Document HEARTBEAT operation
- Fix authentication header format

---

## High Priority Updates

### 4. All Performance Collectors - MISSING DELTA FUNCTIONALITY

**Severity:** High - Major feature omission

#### Affected Files

- CPU-Collector.md
- Memory-Collector.md
- Disk-Collector.md
- Network-Collector.md
- TCP-Collector.md
- NUMA-Collector.md

#### Missing Documentation

- DeltaAwareCollector interface implementation
- Delta field in data structures
- Per-second rate calculations
- Counter reset detection
- CollectWithDelta() method

#### Required Changes for Each

1. Add Delta field to data structure documentation
2. Document DeltaData structure with rate fields
3. Add section on delta calculation capabilities
4. Update sample JSON outputs to include delta
5. Document delta configuration options

---

### 5. Architecture-Overview.md - MISSING MAJOR COMPONENTS

**Severity:** High - Architectural gaps

#### Missing Components

- Hardware Manager (`/internal/hardware/manager.go`)
- eBPF Core Manager (`/pkg/ebpf/core/core.go`)
- ExecSnoop eBPF collector
- Delta-aware collector patterns

#### Required Changes

- Add Hardware Manager section with topology discovery
- Add eBPF Core Manager section with CO-RE support
- Update collector list (13+ types, not 5)
- Document OnceContinuousCollector pattern
- Update architecture diagrams

---

### 6. Performance-Monitoring.md - OUTDATED INTERFACES

**Severity:** High - Core abstractions wrong

#### Issues Found

- Missing DeltaAwareCollector interface
- Wrong collector interface definitions
- Missing collector status tracking
- Missing BaseDeltaCollector

#### Required Changes

- Update interface definitions with three-tier hierarchy
- Document DeltaAwareCollector interface
- Add collector status and lifecycle section
- Document capabilities system
- Fix registration patterns

---

## Medium Priority Updates

### 7. Load-Collector.md - MISSING FIELD

**Severity:** Medium - Incomplete data structure

#### Missing

- `BlockedProcs` field from `/proc/stat`

#### Required Changes

- Add BlockedProcs to data structure
- Add to metrics table
- Update sample JSON outputs
- Document /proc/stat as tertiary data source

---

### 8. Memory-Info-Collector.md - MISSING FIELDS

**Severity:** Medium - Incomplete data structure

#### Missing

- `NUMAEnabled` boolean field
- `NUMABalancingAvailable` boolean field
- `Distances` array in NUMANode

#### Required Changes

- Update MemoryInfo struct documentation
- Update NUMANode struct documentation
- Add fields to metrics table
- Update sample JSON outputs

---

### 9. NUMA-Collector.md - MULTIPLE ISSUES

**Severity:** Medium - Name and structure issues

#### Issues

- Wrong MetricType (should be "numa_stats" not "numa")
- Wrong struct names (NUMAStatistics not NUMAStats)
- Missing delta support documentation
- Wrong file path (numa_stats.go not numa.go)

#### Required Changes

- Fix all references from "numa" to "numa_stats"
- Update struct names
- Add delta documentation
- Fix file path references

---

## Low Priority Updates

### 10. Process-Collector.md - CAPABILITY STRUCTURE

**Severity:** Low - Minor structural update

#### Issue

- Shows old RequiresRoot/RequiresEBPF booleans
- Should use RequiredCapabilities array

#### Required Change

```go
// Old (wrong)
RequiresRoot: false
RequiresEBPF: false

// New (correct)
RequiredCapabilities: nil
```

---

### 11. Kernel-Collector.md - CAPABILITY STRUCTURE

**Severity:** Low - Minor structural update

#### Issue

- Shows old capability structure
- Should show CAP_SYSLOG requirement

#### Required Change

```go
RequiredCapabilities: []capabilities.Capability{capabilities.CAP_SYSLOG}
```

---

### 12. Execsnoop-Collector.md - MINOR UPDATES

**Severity:** Low - Reference updates

#### Issues

- References old feature branch
- Missing some error handling details

#### Required Changes

- Update GitHub links to main branch
- Document event dropping behavior
- Add CAP_SYSLOG explanation

---

### 13. TCP-Collector.md - REGISTRATION MISMATCH

**Severity:** Low - Capability confusion

#### Issue

- Registered as continuous but capabilities say false
- Missing delta documentation

#### Required Changes

- Clarify continuous registration
- Add delta functionality section

---

### 14. Disk-Info-Collector.md - MINOR CORRECTIONS

**Severity:** Low - Small fixes

#### Issues

- Mentions OnceContinuousCollector incorrectly
- Missing RequiredCapabilities: none

#### Required Changes

- Remove specific wrapper mention
- Add RequiredCapabilities field

---

### 15. Network-Info-Collector.md - LINE NUMBER

**Severity:** Low - Reference update

#### Issue

- Wrong line number for types.go reference

#### Required Change

- Update from line 493 to line 781

---

## Documentation Patterns to Apply Globally

### 1. Capability System Update

Replace all occurrences of:

```go
RequiresRoot: bool
RequiresEBPF: bool
```

With:

```go
RequiredCapabilities: []capabilities.Capability{...}
```

### 2. Delta Field Addition

Add to all performance collector data structures:

```go
Delta *[Type]DeltaData `json:"delta,omitempty"`
```

### 3. Delta Methods Documentation

Add for all delta-aware collectors:

- `CollectWithDelta(ctx, config) (any, error)`
- `GetDeltaCapabilities() []string`
- `ResetDeltaState() error`
- `HasDeltaState() bool`

### 4. Sample JSON Updates

All performance collector JSON examples need delta field:

```json
{
  "existing_fields": "...",
  "Delta": {
    "field_deltas": 123,
    "field_per_sec": 45.6,
    "Timestamp": "2024-01-01T00:00:00Z",
    "IntervalSeconds": 60.0
  }
}
```

## Summary Statistics

- **Total Pages Analyzed:** 20+ collector and architecture pages
- **Critical Issues:** 3 pages need complete rewrites
- **High Priority:** 6 pages need major updates
- **Medium Priority:** 3 pages need field additions
- **Low Priority:** 6 pages need minor corrections
- **Accurate:** 3 pages (CPU Info, Network Info, mostly Disk Info)

## Recommended Action Plan

1. **Week 1:** Fix critical API and configuration documentation
2. **Week 2:** Add delta functionality to all collectors
3. **Week 3:** Update architecture and add missing components
4. **Week 4:** Apply minor corrections and validate all examples

This documentation update will bring the wiki in alignment with the actual system-agent implementation on the main branch.
