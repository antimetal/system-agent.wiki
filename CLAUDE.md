# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **documentation wiki repository** for the Antimetal System Agent, a Kubernetes controller that monitors infrastructure and streams data to the Antimetal platform. The repository contains comprehensive documentation in Markdown format covering architecture, deployment, API reference, and development guides.

**Project**: https://github.com/antimetal/system-agent  
**Wiki**: https://github.com/antimetal/system-agent/wiki

**Important**: This is a documentation-only repository. There is no source code, build system, or executable components here.

See `Home.md` for complete navigation and organization of all documentation.

## Development Workflow

Since this is a documentation repository, development consists of:

1. **Content Updates**: Editing existing .md files
2. **New Documentation**: Adding new .md files for features
3. **Cross-References**: Maintaining internal links between documents
4. **Consistency**: Following established documentation patterns

### Wiki Conventions
- Wiki structure follows GitHub Wiki conventions with .md files
- Internal wiki links should NOT include .md extension (use `[Link](Page-Name)` not `[Link](Page-Name.md)`)
- Wiki is published at: https://github.com/antimetal/system-agent/wiki

## Common Tasks

### Editing Documentation
- All files are in Markdown format using GitHub flavor
- Use consistent heading hierarchy (H1 for titles, H2 for major sections)
- Include code examples with proper syntax highlighting
- Cross-reference related documentation using relative links

### Adding New Documentation
- Follow naming convention: `Component-Name.md` or `Feature-Name.md`
- Add entry to `Home.md` navigation structure
- Include standard sections: Overview, Technical Details, Examples, Next Steps

### Internal Navigation
- Use relative links: `[Architecture Overview](Architecture-Overview)`
- Maintain bidirectional links between related documents
- Update `Home.md` when adding new major documentation

## Documentation Patterns

### Standard Structure
```markdown
# Title

## Overview
Brief description and purpose

## Technical Details
Implementation specifics, interfaces, data structures

## Examples
Code samples and usage patterns

## Configuration
Available settings and options

## Next Steps
Links to related documentation
```

### Code Examples
Use proper language tags for syntax highlighting:
- `go` for Go code
- `yaml` for YAML configuration
- `bash` for shell commands
- `protobuf` for Protocol Buffer definitions

### Cross-References
- Link to specific sections: `[Custom Collectors](Custom-Collectors)`
- Reference line numbers when applicable: `architecture.go:125`
- Use descriptive link text, avoid "click here"

## System Agent Architecture (Documentation Context)

The documented system follows these key patterns:

### Component Architecture
- **Event-Driven**: Components communicate through channels and events
- **Interface-Based**: Clean abstractions (Provider, Collector interfaces)
- **Pluggable**: Extensible collector and provider systems
- **Cloud-Agnostic**: Supports EKS, GKE, AKS, KIND

### Key Interfaces
```go
// Cloud Provider Interface
type Provider interface {
    Name() string
    ClusterName(ctx context.Context) (string, error)
    Region(ctx context.Context) (string, error)
}

// Collector Interface
type Collector interface {
    Name() string
    Collect(ctx context.Context) (any, error)
}
```

### Performance Collectors
- **PointCollector**: One-shot data collection from `/proc`, `/sys`
- **ContinuousCollector**: Streaming collection with lifecycle management
- **Data Sources**: Linux kernel interfaces, eBPF programs
- **Metrics**: CPU, Memory, Network, Disk, NUMA, Process stats

### Data Flow
```
Kubernetes API → Controller → Resource Store → Intake Worker → gRPC → Platform
Linux Kernel → Collectors → Performance Manager → Metrics Store
```

## Documentation Quality Guidelines

- **Accuracy**: Keep technical details current with actual implementation
- **Completeness**: Cover all configuration options and use cases
- **Clarity**: Use clear, concise language with practical examples
- **Navigation**: Maintain logical flow between related topics
- **Updates**: Timestamp significant changes and maintain version references

When updating documentation, ensure consistency with the established patterns and maintain the comprehensive cross-reference structure that makes this wiki navigable and useful for developers and operators.
