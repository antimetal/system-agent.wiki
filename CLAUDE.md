# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **documentation wiki repository** for the Antimetal System Agent, a Kubernetes controller that monitors
infrastructure and streams data to the Antimetal platform. The repository contains comprehensive documentation in
Markdown format covering architecture, deployment, API reference, and development guides.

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

### Wiki Conventions (GitHub Wiki with Gollum)

GitHub Wiki uses [Gollum](https://github.com/gollum/gollum), a Git-powered wiki system. Understanding Gollum's behavior is crucial for proper wiki maintenance.

#### How GitHub Wiki/Gollum Works

1. **Git-backed Storage**: Every wiki page is a file in a Git repository (cloned as `.wiki.git`)
2. **Automatic Link Resolution**: Gollum handles page name to file mapping automatically
3. **Multiple Markup Support**: While Gollum supports various formats, we use Markdown exclusively
4. **Web and Local Editing**: Can be edited through GitHub web interface or locally via Git

#### Gollum-Specific Best Practices

1. **Page Naming**:
   - Use hyphens for spaces in filenames: `CPU-Collector.md`
   - Gollum automatically handles spaces in link text: `[CPU Collector](CPU-Collector)`
   - Page names are case-sensitive in links

2. **Link Format**:
   - Never include `.md` extension in internal links
   - Use page name exactly as it appears in the filename (minus `.md`)
   - Subdirectory pages: `[Overview](Cgroup/Overview)` for `Cgroup/Overview.md` (example)

3. **Subdirectories**:
   - Gollum supports subdirectories for organization
   - Links to subdirectory pages use forward slash: `Cgroup/CPU-Collector`
   - Subdirectories appear as folders in the wiki sidebar

4. **Special Pages**:
   - `Home.md` is the wiki landing page
   - `_Sidebar.md` creates a custom sidebar (we don't use this)
   - `_Footer.md` creates a custom footer (we don't use this)

#### Common Pitfalls and Solutions

**Pitfall 1: Broken Links from File Extensions**

- ❌ Wrong: `[Link](Page.md)` (don't use .md extension)
- ✅ Right: `[Link](Page)` (just the page name)
- **Why**: Gollum strips extensions when resolving links

**Pitfall 2: Incorrect Subdirectory Links**

- ❌ Wrong: `[Link](./Cgroup/Page)` (no relative paths)
- ❌ Wrong: `[Link](Cgroup/Page.md)` (no extensions)
- ✅ Right: `[Link](Cgroup/Page)` (absolute from wiki root)
- **Why**: Gollum uses absolute paths from wiki root, no extensions

**Pitfall 3: Case Sensitivity Issues**

- ❌ Wrong: `[Link](cpu-collector)` when file is `CPU-Collector.md`
- ✅ Right: `[Link](CPU-Collector)` (match case exactly)
- **Why**: Gollum links are case-sensitive

**Pitfall 4: Spaces in Filenames**

- ❌ Avoid: `CPU Collector.md` (spaces in filenames)
- ✅ Prefer: `CPU-Collector.md` (hyphens instead)
- **Why**: While Gollum handles spaces, hyphens are more URL-friendly

**Pitfall 5: Analyzer Script Limitations**

- Our `analyze-wiki.js` doesn't fully replicate Gollum's link resolution
- False positives for subdirectory links (e.g., `Cgroup/Overview`)
- **Solution**: Manually verify subdirectory links work in the actual wiki

**Pitfall 6: Wiki Cloning**

- ❌ Wrong: `git clone https://github.com/antimetal/system-agent`
- ✅ Right: `git clone https://github.com/antimetal/system-agent.wiki.git`
- **Why**: Wiki is a separate repository with `.wiki` suffix

#### Testing Wiki Changes Locally

1. **Clone the Wiki**:

   ```bash
   git clone https://github.com/antimetal/system-agent.wiki.git
   cd system-agent.wiki
   ```

2. **Install Gollum** (optional, for local preview):

   ```bash
   gem install gollum
   gollum --port 4567
   # Visit http://localhost:4567
   ```

3. **Make Changes**:
   - Edit `.md` files directly
   - Follow link format rules above
   - Test links in local Gollum instance

4. **Push Changes**:

   ```bash
   git add .
   git commit -m "Update documentation"
   git push
   ```

#### Wiki Structure Best Practices

1. **Flat vs Nested**:
   - Keep most pages at root level for simplicity
   - Use subdirectories only for closely related sets (e.g., `Cgroup/`)
   - Maximum 2 levels deep for maintainability

2. **Navigation**:
   - Maintain `Home.md` as the primary navigation hub
   - Include "Related" sections at page bottom
   - Use consistent heading hierarchy

3. **File Organization**:

   ```
   system-agent.wiki/
   ├── Home.md                 # Main navigation
   ├── *.md                    # Feature/component pages
   ├── Cgroup/                 # Related collector docs
   │   ├── Overview.md
   │   ├── CPU-Collector.md
   │   └── Memory-Collector.md
   └── scripts/                # Maintenance scripts
   ```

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

### Code Link Policy

When referencing code from the system-agent repository:

#### **For Code Example Blocks**

When including actual code snippets in documentation:

1. **Always Include Source Links**: Every code block showing real implementation code MUST include a link to the original source
2. **Use Permalinks with Commit Hash**: Links MUST use a specific commit hash, not `main` or `master` branches
3. **Include Line Ranges**: Links MUST specify the exact line range being referenced

**Format:**

```markdown
```go
// Source: https://github.com/antimetal/system-agent/blob/COMMIT_HASH/path/to/file.go#L10-L25
type Example struct {
    Field string
}
```

```

#### **For File References**

When simply referencing source files without showing code:

1. **Use Permalinks**: Links MUST use a specific commit hash
2. **Line Numbers Optional**: Line numbers are NOT required when linking to entire files
3. **Descriptive Text**: Use clear link text describing what the file contains

**Format:**
```markdown
- **Source**: [`pkg/performance/collectors/cpu.go`](https://github.com/antimetal/system-agent/blob/COMMIT_HASH/pkg/performance/collectors/cpu.go)
- **Types**: [`pkg/performance/types.go`](https://github.com/antimetal/system-agent/blob/COMMIT_HASH/pkg/performance/types.go)
```

#### **Examples**

✅ **CORRECT** - Code block with line numbers:

```markdown
// Source: https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go#L846-L868
```

✅ **CORRECT** - File reference without line numbers:

```markdown
Source: [`pkg/performance/collectors/cpu.go`](https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/collectors/cpu.go)
```

❌ **INCORRECT** - Using main branch (links will break):

```markdown
// Source: https://github.com/antimetal/system-agent/blob/main/pkg/performance/types.go
```

❌ **INCORRECT** - Code block without line numbers:

```markdown
```go
// Source: https://github.com/antimetal/system-agent/blob/37091605e61bac35894860b27cc58005fc9de6ee/pkg/performance/types.go
type Example struct { ... }
```

```

#### **Getting the Commit Hash**

From the system-agent repository:
```bash
cd ~/am/system-agent
git rev-parse HEAD
```

#### **Rationale**

- **Stability**: Code evolves, but documentation should reference the exact version it describes
- **Accuracy**: Line numbers change; permalinks ensure readers see the correct code
- **Traceability**: Readers can verify documentation matches a specific implementation version

### Cross-References

- Link to specific sections: `[Custom Collectors](Custom-Collectors)`
- Reference line numbers when applicable: `architecture.go:125`
- Use descriptive link text, avoid "click here"
- For GitHub source code references, use full URLs: `https://github.com/antimetal/system-agent/blob/main/pkg/performance/collectors/cpu.go`
- When referencing specific line numbers in source code, use GitHub's line number format: `https://github.com/antimetal/system-agent/blob/main/pkg/performance/types.go#L408-L447`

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

```text
Kubernetes API --> Controller --> Resource Store --> Intake Worker --> gRPC --> Platform
Linux Kernel --> Collectors --> Performance Manager --> Metrics Store
```

## Documentation Quality Guidelines

- **Accuracy**: Keep technical details current with actual implementation
- **Completeness**: Cover all configuration options and use cases
- **Clarity**: Use clear, concise language with practical examples
- **Navigation**: Maintain logical flow between related topics
- **Updates**: Timestamp significant changes and maintain version references

When updating documentation, ensure consistency with the established patterns and maintain the comprehensive
cross-reference structure that makes this wiki navigable and useful for developers and operators.

## Documentation Maintenance Tools

This repository includes automated tools for maintaining documentation quality. Use these tools to ensure
consistency and catch issues early.

### Available Tools

The following tools are configured and ready to use:

1. **markdown-link-check** - Validates internal and external links
2. **markdownlint** - Enforces consistent formatting
3. **Vale** - Style guide and terminology checking (requires initial setup)
4. **Custom Wiki Analyzer** - Structure validation and broken link detection (see details below)
5. **Code Link Checker** - Validates and updates source code permalinks (see details below)

### Wiki Analyzer Tool

The custom wiki analyzer (`scripts/analyze-wiki.js`) provides comprehensive wiki health analysis:

**Features:**

- Detects broken internal links (missing target pages)
- Identifies orphaned pages (not linked from anywhere)
- Provides backlink analysis
- Generates actionable recommendations

**Output includes:**

- Total file count and link statistics
- List of broken links with source locations
- Orphaned files that need linking
- Specific recommendations for improvements

### Code Link Checker Tool

The code link checker (`scripts/update-code-links.sh`) helps maintain accurate source code references:

**Features:**

- Scans all markdown files for GitHub links to system-agent repository
- Identifies outdated commit hashes
- Generates update commands for Claude
- Validates line number ranges

**Usage:**

```bash
# Check status of code links
npm run check:code-links

# Get instructions to update links
npm run update:code-links
```

**When to Use:**

- After pulling latest system-agent changes
- Before major documentation releases
- When updating code examples
- During periodic documentation maintenance

**Update Process:**

1. Run `npm run check:code-links` to identify outdated links
2. Use the generated Claude prompt to update all links
3. Verify line numbers still point to correct code
4. Update code examples if implementation changed
5. Run `npm run check:links` to validate

### Best Practices for Tool Usage

#### Before Making Changes

```bash
# Run comprehensive analysis to understand current state
npm run analyze:structure

# Check existing issues
npm run check:all
```

#### During Development

```bash
# Fix formatting issues automatically as you work
npm run lint:markdown:fix

# Check links after adding new ones
npm run check:links

# Validate Mermaid diagrams after adding/modifying
npm run check:mermaid  # All diagrams
npm run check:mermaid:single filename.md  # Single file
```

#### Before Committing

```bash
# Final validation - all checks must pass
npm run check:all

# If issues found, fix them before committing
npm run lint:markdown:fix  # Auto-fix formatting
# Manually fix broken links and style issues
```

### Rules for Tool Integration

#### 1. **Always Use Tools Before Committing**

- **Rule**: Run `npm run check:all` before every commit
- **Rationale**: Prevents broken links and formatting issues from entering the repository
- **Exception**: Emergency fixes can be committed with issues, but must be fixed in follow-up commit

#### 2. **Fix Formatting Issues Automatically**

- **Rule**: Use `npm run lint:markdown:fix` to auto-resolve formatting
- **Rationale**: Maintains consistency without manual effort
- **Exception**: Review auto-fixes to ensure they don't break intentional formatting

#### 3. **Validate New Links Immediately**

- **Rule**: After adding any internal link, run `npm run check:links:single filename.md`
- **Rationale**: Catches typos and missing files before they propagate
- **Exception**: External links may be temporarily unreachable

#### 4. **Address Broken Links Systematically**

- **Rule**: When adding new pages referenced elsewhere, create placeholder content immediately
- **Rationale**: Prevents accumulation of broken links
- **Template**: Use minimal structure with "TODO" sections rather than empty files

#### 5. **Use Structure Analysis for Major Changes**

- **Rule**: Run `npm run analyze:structure` before reorganizing navigation or adding multiple pages
- **Rationale**: Provides comprehensive view of wiki health and relationships
- **Action**: Review orphaned files and missing references before proceeding

#### 6. **Terminology Consistency**

- **Rule**: Follow Vale suggestions for technical terminology
- **Standard Terms**:
  - "Kubernetes" not "k8s" or "K8S"
  - "gRPC" not "grpc" or "GRPC"
  - "System Agent" not "system-agent"
  - "eBPF" not "ebpf" or "EBPF"
- **Override**: Technical accuracy takes precedence over style rules

#### 7. **Link Format Standards**

- **Rule**: Internal wiki links must not include `.md` extension
- **Format**: Use actual page names, like `[CPU Collector](CPU-Collector)` without .md extension
- **Rationale**: GitHub Wiki uses Gollum under the hood, which requires this format for proper navigation
- **Common Mistakes**:
  - Wrong: `[Link](./CPU-Collector.md)` - Don't use file paths  
  - Wrong: `[Link](CPU-Collector.md)` - Don't include .md extension  
  - Right: `[Link](CPU-Collector)` - Just the page name

#### 8. **Handle Tool Conflicts Gracefully**

- **Rule**: If tools conflict (e.g., line length vs readability), document exceptions
- **Process**: Add exceptions to configuration files rather than ignoring tools
- **Documentation**: Comment exceptions in config files with rationale

#### 9. **Validate Mermaid Diagrams**

- **Rule**: All Mermaid diagrams must be valid and render correctly
- **Tool**: Use `npm run check:mermaid` to validate syntax
- **Common Issues**:
  - Missing quotes around node labels with special characters
  - Incorrect arrow syntax (use --> not ->)
  - Unbalanced brackets or parentheses
- **Testing**: Preview diagrams locally before committing

### Workflow Integration

#### Local Development Workflow

```bash
# 1. Before starting work
npm run check:all                    # Understand current state

# 2. During development
npm run lint:markdown:fix            # Fix formatting as you go
npm run check:links:single file.md   # Validate new links

# 3. Before committing
npm run check:all                    # Comprehensive validation
npm run analyze:structure            # Check overall wiki health

# 4. Address any issues found
npm run lint:markdown:fix            # Auto-fix what you can
# Manually resolve broken links, style issues, structure problems
```

#### GitHub Actions Integration

- **Automatic**: All tools run on every push/PR via `.github/workflows/docs.yml`
- **Enforcement**: PRs should not be merged with failing documentation checks
- **Reports**: Check Actions tab for detailed results and artifacts

#### Tool Configuration Management

- **Customization**: Modify `.markdownlint.json`, `.vale.ini`, etc. as wiki evolves
- **Version Control**: All tool configurations are version controlled
- **Documentation**: Changes to tool behavior should be documented in this file

### Troubleshooting Common Issues

#### Vale Setup

Vale requires both the Vale CLI and style guides to be installed:

```bash
# Install Vale CLI (choose one method):
# macOS with Homebrew:
brew install vale

# Or download from: https://github.com/errata-ai/vale/releases

# Install style guides (automated):
./scripts/install-vale-styles.sh

# Or manually install Vale styles:
vale sync  # If Vale supports it
# OR
cd .vale/styles
git clone https://github.com/errata-ai/Microsoft.git
git clone https://github.com/errata-ai/write-good.git
```

**Note**: Vale is optional for local development but used in CI/CD.

#### False Positive Links

Common scenarios and solutions:

**Temporary External URLs**:

```json
// Add to .markdown-link-check.json
{
  "ignorePatterns": [
    {"pattern": "^http://localhost"},
    {"pattern": "^https://internal.company.com"}
  ]
}
```

**Dynamic or Protected URLs**:

```json
// Add specific timeout and retry settings
{
  "timeout": "20s",
  "retryOn429": true,
  "aliveStatusCodes": [200, 206, 301, 302, 403, 999]
}
```

**Wiki-Internal Links**:

- Ensure no `.md` extension in links
- Use exact page names (case-sensitive)
- Check for special characters in page names

#### Style Guide Conflicts

```bash
# Disable specific Vale rules in .vale.ini
write-good.TooWordy = NO
```

#### Formatting Conflicts

```bash
# Adjust markdownlint rules in .markdownlint.json
{
  "MD013": {"line_length": 120}  # Adjust line length
}
```

### When to Override Tools

#### Acceptable Overrides

1. **Technical Accuracy**: Code examples that violate formatting for clarity
2. **External Dependencies**: Links to third-party services that may be temporarily down
3. **Legacy Content**: Existing documentation that would require major restructuring

#### Unacceptable Overrides

1. **Convenience**: Skipping checks because they take time
2. **Disagreement**: Ignoring style rules due to personal preference
3. **Accumulation**: Allowing multiple violations to build up over time

### Tool Maintenance

#### Regular Tasks

- **Monthly**: Review and update Vale style guides
- **Quarterly**: Update tool versions in package.json
- **As Needed**: Adjust configurations based on false positives

#### When Adding New Tools

1. Add configuration files to repository
2. Update GitHub Actions workflow
3. Add npm scripts to package.json
4. Document usage in this section
5. Test thoroughly before deploying

### Pre-commit Hook Setup (Optional)

To automatically run documentation checks before committing:

```bash
# Install husky for git hooks
npm install --save-dev husky

# Initialize husky
npx husky install

# Add pre-commit hook
npx husky add .husky/pre-commit "npm run check:all"

# Make hook executable
chmod +x .husky/pre-commit
```

**Note:** Pre-commit hooks can slow down commits. Consider using:

- `npm run lint:markdown` only for faster checks
- `--no-verify` flag to skip hooks when needed
- GitHub Actions for comprehensive validation

This systematic approach ensures documentation quality while maintaining development velocity.


## Additional Documentation Best Practices

### Current State Documentation Policy

**IMPORTANT**: The wiki documents the CURRENT state of the System Agent, not its history.

#### What to Avoid

- **Historical References**: Do not include "previously known as", "formerly", or "renamed from" notes
- **Version History**: Avoid "In v1.0...", "Before version X..." unless absolutely critical for understanding
- **Migration Notes**: Do not embed migration guides in main documentation pages
- **Change Tracking**: The wiki is not a changelog - use Git history and releases for that

#### Examples

❌ **Incorrect - Includes History**:

```markdown
The Performance Manager (previously known as Hardware Manager) coordinates...

The `cpu_percent` field (renamed from `cpu_usage` in v2.0) represents...

BlorpManager was renamed from BlorpsManager to better reflect...
```

✅ **Correct - Current State Only**:

```markdown
The Performance Manager coordinates the lifecycle of performance collectors...

The `cpu_percent` field represents CPU utilization as a percentage...

BlorpManager handles the processing of blorp events...
```

#### Exceptions

Historical information is only appropriate when:

1. **Breaking Changes**: In dedicated migration guides (separate from main docs)
2. **API Versioning**: When documenting multiple supported API versions
3. **Deprecation Notices**: Clear warnings about features being removed

#### Rationale

- **Clarity**: Historical notes clutter documentation and confuse new users
- **Maintenance**: Reduces documentation debt and conflicting information
- **Focus**: Keeps attention on how the system works now, not how it used to work
- **Git History**: Version control already tracks changes perfectly

### Creating New Documentation Pages

When creating new documentation pages, especially those referenced by existing pages:

1. **Immediate Placeholder Creation**: If a page is referenced but doesn't exist yet, create it immediately with a
   "Work in Progress" warning
2. **Standard WIP Header**: Use this format for pages under development:

   ```markdown
   > **⚠️ Work in Progress**: This documentation is currently being developed and may be incomplete or subject to change.
   ```

3. **Minimal Structure**: Even WIP pages should have basic structure (Overview, sections planned)
4. **Track in Linear/GitHub**: Create issues for documentation work to ensure completion


### Common Documentation Patterns for System Agent

Based on the existing documentation structure, follow these patterns:

#### Documentation Architecture Separation

##### Purpose and Philosophy

The System Agent follows a clean architectural separation between data collectors and data consumers. This separation MUST be reflected in documentation to maintain clarity, modularity, and accurate representation of the system design.

##### Collector Documentation

Performance collectors (in `Performance/Collectors/`) should document ONLY:

**What to Include:**

- What data they collect and how they gather it
- Data structures they emit (e.g., `MetricEvent` contents)
- Collection behavior and timing
- System requirements (e.g., `/proc` files, permissions, kernel features)
- Configuration options specific to collection
- Performance impact of collection
- Platform-specific collection considerations

**What NOT to Include:**

- How consumers process the data
- OpenTelemetry export strategies
- Transformation logic in consumers
- Consumer-specific configuration
- Details about metric naming in export formats
- Consumer-side aggregation or processing

**Example of Correct Separation:**

```markdown
## Data Structure

The kernel collector emits events with this structure:

```go
MetricEvent{
    MetricType: MetricTypeKernel,
    Data: KernelStats{
        BootTime: 1234567890,
        // ... other fields
    }
}
```

For information on how these metrics are exported to OpenTelemetry, see
[OpenTelemetry Integration](OpenTelemetry-Integration).

```

##### Consumer/Exporter Documentation

Consumer documentation (e.g., `OpenTelemetry-Integration.md`) should document:

**What to Include:**
- How they subscribe to and receive events
- Event processing and transformation logic
- Export strategies and protocols
- Metric naming and labeling conventions
- Aggregation and batching behavior
- Consumer-specific configuration
- Integration with external systems

**What NOT to Include:**
- Details of how collectors gather data
- Collector implementation specifics
- System-level data gathering requirements
- Collector performance characteristics

**Example of Correct Reference:**
```markdown
## Kernel Metrics

The OTEL exporter processes kernel statistics from the [Kernel Collector](Kernel-Collector):

- Receives `MetricTypeKernel` events
- Transforms `BootTime` to gauge metric `system.boot_time`
- Exports with resource attributes for host identification

For details on what kernel data is collected, see [Kernel Collector](Kernel-Collector).
```

##### Maintaining Decoupling

**Key Principles:**

1. **Event Router Abstraction**: Collectors emit events to the router, they don't know about consumers
2. **Consumer Independence**: Consumers process events, they don't know how collectors gather data
3. **Cross-References Over Duplication**: Use links between pages rather than duplicating information
4. **Clear Boundaries**: If tempted to document consumer behavior in a collector page, add a cross-reference instead

**Red Flags to Avoid:**

- ❌ Collector documentation describing OTEL metric names
- ❌ Consumer documentation explaining `/proc` file parsing
- ❌ Mixing collection and export configuration in same section
- ❌ Collector pages with "How it's exported" sections
- ❌ Consumer pages with "How it's collected" details

**Correct Patterns:**

- ✅ Collector: "Emits `MetricEvent` with type `MetricTypeCPU`"
- ✅ Consumer: "Processes `MetricTypeCPU` events into OTEL metrics"
- ✅ Cross-reference: "See [OpenTelemetry Integration](OpenTelemetry-Integration) for export details"
- ✅ Clear ownership: Each page owns its domain knowledge

##### Review Checklist for Separation

When reviewing or writing documentation:

- [ ] Does collector documentation focus solely on collection?
- [ ] Does consumer documentation focus solely on processing/export?
- [ ] Are cross-references used instead of duplication?
- [ ] Is the event router abstraction preserved?
- [ ] Are configuration sections clearly separated by component?
- [ ] Would changes to consumer not require collector doc updates?
- [ ] Would changes to collector not require consumer doc updates?

##### Example Architecture Flow

```
Collector Documentation Domain:
[System] -> [Collector] -> [MetricEvent]
                              ↓
                        (Event Router)
                              ↓
Consumer Documentation Domain:
[MetricEvent] -> [Consumer] -> [External System]
```

Each documentation page should stay within its domain, using cross-references to connect the flow.

#### Strict Style Guide for Collector Documentation

This style guide ensures consistency across all performance collector documentation. All collector documentation MUST follow these guidelines exactly.

##### 1. Page Title Format

```markdown
# [Name] Collector
```

- Use proper spacing: "CPU Collector" not "CPUCollector"
- Always end with "Collector"
- Exception: Cgroup collectors use "Cgroup [Type] Collector" format

##### 2. Required Section Order

All collector documentation MUST include these sections in this exact order:

```markdown
## Overview
## Technical Details  
## Collected Metrics
## Data Structure
## Delta Calculation Support  (if applicable)
## API Changes  (if applicable)
## Configuration
## Platform Considerations
## Common Issues
## Examples
## Performance Impact
## Related Collectors
```

##### 3. Section Content Standards

###### Overview Section

- 2-3 paragraphs maximum
- First paragraph: What the collector does and why it's important
- Second paragraph: Key capabilities and use cases
- Include bullet list of key features if appropriate

###### Technical Details Section

MUST use this exact table format:

```markdown
## Technical Details

| Property | Value |
|----------|-------|
| **MetricType** | `MetricTypeName` ("string_value") |
| **Collection Mode** | One-shot / Continuous / Both |
| **Data Sources** | `/proc/file`, `/sys/file` |
| **Platform** | Linux only / Cross-platform |
| **Availability** | System Agent v1.0.0+ |
```

For collectors with capabilities, add after the table:

```markdown
### Capabilities

```go
CollectorCapabilities{
    SupportsOneShot:    true,
    SupportsContinuous: false,
    RequiresRoot:       false,
    RequiresEBPF:       false,
    MinKernelVersion:   "2.6.0",
}
```

###### Collected Metrics Section

MUST use this exact table format:

```markdown
## Collected Metrics

| Field | Type | Description | Source |
|-------|------|-------------|--------|
| `FieldName` | `type` | Clear description | `/proc/stat` field or calculation |
```

- Use backticks for field names and types
- Include source file/field or "Calculated" for derived metrics
- Group related metrics with subheadings if > 10 metrics
- Order: Most important/commonly used metrics first

###### Data Structure Section

```markdown
## Data Structure

```go
type CollectorNameStats struct {
    // Field documentation
    FieldName type `json:"field_name"`
}
```

**Source**: [`pkg/performance/collectors/name.go`](link)

```

- Include the actual struct definition
- Add source link to implementation
- Use permalinks with commit hash

###### Delta Calculation Support Section (if applicable)

```markdown
## Delta Calculation Support

This collector supports delta calculations for rate-based metrics:

| Field | Delta Calculation | Unit |
|-------|------------------|------|
| `BytesSent` | Per-second rate | bytes/sec |
```

###### API Changes Section (if applicable)

```markdown
## API Changes

### Version 2.0.0
- **Breaking**: Changed return type from `[]Type` to `[]*Type`
- **Migration**: Update consumers to handle pointers

```go
// Before (v1.x)
stats := collector.Collect()
value := stats[0].Field

// After (v2.x)  
stats := collector.Collect()
value := stats[0].Field  // No change needed for field access
```

```

###### Configuration Section

```markdown
## Configuration

### Collector Configuration

```yaml
performance:
  collectors:
    collector_name:
      enabled: true
      interval: 10s
      # Collector-specific options
      option: value
```

### Container Deployment

When running in a container, ensure proper volume mounts:

```yaml
volumes:
  - /proc:/host/proc:ro
  - /sys:/host/sys:ro
  
environment:
  HOST_PROC: /host/proc
  HOST_SYS: /host/sys
```

```

###### Platform Considerations Section

Include in this order:
1. Operating system requirements
2. Kernel version requirements
3. Required kernel features/modules
4. Container-specific considerations
5. Architecture-specific notes (if any)

###### Common Issues Section

Use this heading (not "Troubleshooting"):

```markdown
## Common Issues

### Issue Title

**Symptoms**: What the user observes

**Cause**: Root cause explanation

**Solution**:
```bash
# Commands to diagnose/fix
```

```

###### Examples Section

```markdown
## Examples

### Basic Usage

```go
collector := collectors.NewCollectorName()
stats, err := collector.Collect(ctx)
```

### Sample Output

```json
{
  "MetricType": "type_name",
  "Timestamp": "2024-01-15T10:30:00Z",
  "Data": {
    "field": value
  }
}
```

```

###### Performance Impact Section

```markdown
## Performance Impact

| Metric | Value |
|--------|-------|
| **Collection Time** | < 10ms |
| **Memory Usage** | ~1KB per collection |
| **CPU Overhead** | < 0.1% |
```

###### Related Collectors Section

```markdown
## Related Collectors

- [Name Collector](Name-Collector) - Description of relationship
- [Other Collector](Other-Collector) - How they complement each other
```

##### 4. Formatting Standards

###### Code Blocks

- Always specify language: ` ```go `, ` ```yaml `, ` ```bash `, ` ```json `
- Include source comments for implementation code
- Use 2-space indentation for YAML, 4-space or tabs for Go

###### Tables

- Use GitHub-flavored markdown tables
- Align columns with spaces for readability
- Use `**bold**` for header values in property tables
- Use backticks for code/field names

###### Links

- Internal wiki links: `[Name](Page-Name)` without .md
- Source code: Use permalinks with commit hash
- External links: Full URL with descriptive text

###### Lists

- Use `-` for unordered lists (not `*`)
- Indent nested lists with 2 spaces
- Keep list items concise (1-2 lines max)

##### 5. Info Collectors Exception

Info collectors (CPU-Info, Memory-Info, Disk-Info, Network-Info) follow a simplified pattern:

- Emphasize "one-shot at startup" behavior
- Focus on hardware inventory vs runtime metrics
- Simplified technical details section
- Include hardware detection methodology

##### 6. eBPF Collectors Exception

eBPF collectors (Execsnoop, Opensnoop, Tcpconnect) may include additional sections:

- eBPF Program Details section after Technical Details
- Kernel Feature Requirements subsection
- Security Considerations section

##### 7. Quality Checklist

Before committing collector documentation, verify:

- [ ] Follows exact section order
- [ ] Technical Details uses standard table format
- [ ] MetricType format: `MetricTypeName` ("string_value")
- [ ] Metrics table has Field/Type/Description/Source columns
- [ ] Code examples have language tags
- [ ] Configuration shows both YAML and container setup
- [ ] Common Issues section (not "Troubleshooting")
- [ ] Performance Impact has metrics table
- [ ] Related Collectors links are wiki-format
- [ ] Source links use permalinks with commit hash

##### 8. Model Collector Example

The CPU Collector (`CPU-Collector.md`) and Memory Collector (`Memory-Collector.md`) are model examples that perfectly follow this style guide. When in doubt, refer to these files.

#### For Architecture Documentation

- Use Mermaid diagrams for system architecture
- Include both high-level and detailed component views
- Show data flow with clear directional indicators
- Reference actual code paths and interfaces


### Link Validation Workflow

When working with links:

1. **Check Before Adding**: Verify target pages exist before creating links
2. **Batch Creation**: If adding multiple cross-references, create all target pages first
3. **Use Relative Links**: For wiki internal links, always use relative format without .md
4. **External Links**: For source code, use full GitHub URLs with specific commits/tags when possible

### Research Archive

The `Research-Archive.md` page serves as a centralized repository for deep technical research that informs System Agent development but isn't part of the main documentation flow. This includes:

- **Technology Evaluations**: Detailed analysis of tools and approaches considered for implementation
- **Performance Studies**: Benchmarks and overhead analysis
- **Academic Research**: References to papers and theoretical foundations
- **Future Work**: Technologies being considered for future releases

When adding research content:

1. Add it to the Research Archive rather than creating separate pages
2. Organize by technology category or feature area
3. Include practical findings and implementation considerations
4. Link to relevant production documentation where applicable

### Documentation Review Checklist

Before committing documentation changes:

- [ ] All internal links are wiki-format (no .md extension)
- [ ] All referenced pages exist (even if just placeholders)
- [ ] Code examples have proper syntax highlighting
- [ ] Formatting passes markdownlint checks
- [ ] No broken external links
- [ ] Consistent terminology throughout
- [ ] Navigation updated in Home.md if needed
- [ ] Related pages have bidirectional links
- [ ] Diagrams render correctly (if using Mermaid)
- [ ] Research content goes in Research-Archive.md

### API Changes and Versioning Guidelines

When documenting API changes or version-specific features:

#### 1. **Version References**

- Always specify the System Agent version when documenting features
- Use semantic versioning format: `v1.2.3`
- Example: "Available in System Agent v2.1.0 and later"

#### 2. **Breaking Changes**

When documenting breaking changes:

```markdown
> **⚠️ Breaking Change in v2.0.0**: The `cpu_usage` field has been renamed to `cpu_percent`.
> 
> **Migration Guide:**
> - Update all references from `cpu_usage` to `cpu_percent`
> - The value range remains 0-100
```

#### 3. **API Evolution**

- Keep historical documentation for deprecated features
- Mark deprecated items clearly with version info
- Provide migration paths for deprecated functionality
- Example:

```markdown
### CPU Usage Field (Deprecated)

> **Deprecated in v2.0.0**: Use `cpu_percent` instead.

This field will be removed in v3.0.0.
```

#### 4. **Compatibility Matrix**

For significant changes, maintain a compatibility matrix:

| Feature | v1.x | v2.x | v3.x |
|---------|------|------|------|
| cpu_usage field | ✓ | Deprecated | ✗ |
| cpu_percent field | ✗ | ✓ | ✓ |
| eBPF collectors | ✗ | ✓ | ✓ |

#### 5. **Changelog References**

- Link to relevant changelog entries
- Reference GitHub releases for detailed changes
- Keep API documentation in sync with actual releases
