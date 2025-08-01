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
- Internal wiki links should NOT include .md extension (use `[Architecture Overview](Architecture-Overview)` format)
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

## Documentation Maintenance Tools

This repository includes automated tools for maintaining documentation quality. Use these tools to ensure consistency and catch issues early.

### Available Tools

The following tools are configured and ready to use:

1. **markdown-link-check** - Validates internal and external links
2. **markdownlint** - Enforces consistent formatting
3. **Vale** - Style guide and terminology checking
4. **Custom Wiki Analyzer** - Structure validation and broken link detection
5. **ASCII Diagram Checker** - Validates ASCII box-drawing diagrams for alignment and character issues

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

# Check ASCII diagrams after editing them
npm run check:ascii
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
- **Rationale**: GitHub Wiki requires this format for proper navigation
- **Common Mistakes**:
  - Wrong: `[Link](./CPU-Collector.md)` - Don't use file paths
  - Wrong: `[Link](CPU-Collector.md)` - Don't include .md extension
  - Right: `[Link](CPU-Collector)` - Just the page name

#### 8. **Handle Tool Conflicts Gracefully**

- **Rule**: If tools conflict (e.g., line length vs readability), document exceptions
- **Process**: Add exceptions to configuration files rather than ignoring tools
- **Documentation**: Comment exceptions in config files with rationale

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

#### False Positive Links

```bash
# Add patterns to .markdown-link-check.json
{
  "ignorePatterns": [
    {"pattern": "^http://example.com"}
  ]
}
```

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

This systematic approach ensures documentation quality while maintaining development velocity.

### ASCII Diagram Validation Workflow

When creating or editing ASCII diagrams:

1. **Before Creating**:
   - Plan the box sizes based on content length
   - Use consistent spacing patterns for nesting
   - Choose a standard width (e.g., 63 chars) for outer boxes

2. **During Creation**:
   - Count characters regularly to ensure consistency
   - Test with `npm run check:ascii filename.md` frequently
   - Avoid mixing character sets (Unicode vs ASCII)

3. **Debugging Alignment Issues**:
   ```bash
   # Run validator to find issues
   npm run check:ascii Component-Diagram.md
   
   # Common fixes:
   # - Line too long: Remove spaces between elements
   # - Line too short: Add spaces between elements (not at end)
   # - Jagged edges: Ensure ALL lines match expected width
   ```

4. **Visual Verification**:
   - The validator catches alignment issues that cause jagged edges
   - Always verify the diagram looks correct in the rendered view
   - Use monospace font preview to check vertical alignment

## Additional Documentation Best Practices

### Creating New Documentation Pages

When creating new documentation pages, especially those referenced by existing pages:

1. **Immediate Placeholder Creation**: If a page is referenced but doesn't exist yet, create it immediately with a "Work in Progress" warning
2. **Standard WIP Header**: Use this format for pages under development:
   ```markdown
   > **⚠️ Work in Progress**: This documentation is currently being developed and may be incomplete or subject to change.
   ```
3. **Minimal Structure**: Even WIP pages should have basic structure (Overview, sections planned)
4. **Track in Linear/GitHub**: Create issues for documentation work to ensure completion

### Common Documentation Patterns for System Agent

Based on the existing documentation structure, follow these patterns:

#### For Collector Documentation

```markdown
# [Collector Name] Collector

## Overview
Brief description of what the collector does and why it's important

## Technical Details
- MetricType value
- Data sources (/proc, /sys files)
- Collection mode (one-shot vs continuous)

## Collected Metrics
Table of fields with types and descriptions

## Configuration
How to configure the collector

## Platform Considerations
Linux kernel requirements, container considerations

## Common Issues
Troubleshooting guide

## Examples
Sample output and usage patterns

## Related Collectors
Links to similar or complementary collectors
```

#### For Architecture Documentation

- Use ASCII diagrams for system architecture
- Include both high-level and detailed component views
- Show data flow with clear directional indicators
- Reference actual code paths and interfaces

## ASCII Diagram Guidelines

### Creating Valid ASCII Diagrams

When creating ASCII diagrams in documentation, follow these strict guidelines to ensure they render correctly and pass validation.

#### Use Unicode Box Drawing Characters

**Always use Unicode characters**, never ASCII:

```
✅ Correct:          ❌ Wrong:
┌─────────┐         +----------+
│  Box A  │         |  Box A   |
└─────────┘         +----------+
```

**Character Reference:**
- Corners: `┌` `┐` `└` `┘`
- Lines: `─` (horizontal) `│` (vertical)
- Connectors: `├` `┤` `┬` `┴` `┼`
- Arrows: `▲` `▼` `◄` `►` or `←` `→` `↑` `↓`

#### Common Patterns

**Basic Box:**
```
┌─────────────┐
│   Content   │
└─────────────┘
```

**Connected Boxes:**
```
┌─────────┐     ┌─────────┐
│  Box A  │────▶│  Box B  │
└─────────┘     └─────────┘
```

**Tree Structure:**
```
┌─────────────┐
│    Root     │
└──────┬──────┘
       │
       ├─── ┌─────────┐
       │    │ Child 1 │
       │    └─────────┘
       │
       └─── ┌─────────┐
            │ Child 2 │
            └─────────┘
```

#### Validation Rules

The ASCII validator (`scripts/ascii-validation/corrected-validator.js`) checks for:

1. **Line Length Consistency**: All lines in a box diagram must have the same width
2. **Box Alignment**: Prevents jagged edges by ensuring consistent character counts
3. **Character Set**: Detects Unicode box-drawing characters (┌┐└┘│─├┤┬┴┼)

#### Critical ASCII Diagram Guidelines

Based on extensive validation work, follow these rules:

1. **Consistent Line Lengths**
   - Every line in a complete box structure MUST have the same character count
   - This prevents jagged right edges in monospace rendering
   - Example: If the top border is 63 chars, ALL lines must be 63 chars

2. **No Trailing Spaces**
   - Avoid padding lines with trailing spaces to meet length requirements
   - Instead, adjust internal spacing or box widths

3. **Proper Box Sizing**
   - Ensure inner boxes are wide enough to accommodate their content
   - Text that's too long for its box will push right-side borders out of alignment
   - Bad:  `│ Very long text │  │` (pushes second │ right)
   - Good: `│    Very long text    │` (box sized for content)

4. **Vertical Alignment**
   - All vertical bars (│) at the same nesting level must align in the same column
   - When nesting boxes, ensure consistent spacing:
     ```
     │  ┌─────┐    │  # 2 spaces, box, 4 spaces, │
     │  │     │    │  # Same pattern throughout
     │  └─────┘    │
     ```

5. **Avoid Unicode Arrows in Box Content**
   - Use ASCII arrows (->, <-) instead of Unicode (→, ←) within diagrams
   - Unicode arrows can confuse validators and cause extraction issues

#### Common Pitfalls and Solutions

**Problem**: Nested boxes with inconsistent spacing
```
│  │  Box  │   │   # Wrong: spacing changes
│  │Content│    │  # Wrong: different internal spacing
```

**Solution**: Maintain consistent spacing at each nesting level
```
│  │  Box   │    │  # Correct: consistent spacing
│  │ Content│    │  # Correct: same pattern
```

**Problem**: Text overflow breaking alignment
```
│ │ Very long description │ │  # 30 chars pushes border right
│ │ Short │               │ │  # Inconsistent spacing
```

**Solution**: Size boxes to accommodate longest content
```
│ │  Very long description  │ │  # Padded evenly
│ │         Short           │ │  # Centered/padded
```

#### Acceptable Patterns

These are valid and won't trigger warnings:

- **Annotations**: `│ Server │ ← Port 8080` (ASCII in annotations is OK)
- **Tree Branches**: `└─── ┌─────┐` (separate boxes on same line)
- **Spacing**: Vertical bars with intentional gaps for layout

#### Running Validation

Before committing, validate ASCII diagrams:

```bash
# Check specific file
npm run check:ascii your-file.md

# Check all markdown files
npm run check:ascii **/*.md
```

The validator will identify:
- Mixed character sets
- Incomplete box structures
- Broken connections
- Alignment issues

#### Common Mistakes to Avoid

1. **Mixed Characters in Same Structure**:
   ```
   ❌ Wrong:           ✅ Correct:
   +-----+ ┌─────┐    ┌─────┐ ┌─────┐
   | Mix | │ Box │    │ Box │ │ Box │
   +-----+ └─────┘    └─────┘ └─────┘
   ```

2. **Floating Elements**:
   ```
   ❌ Wrong:           ✅ Correct:
   ┌─────┐            ┌─────┐
   │ Box │            │ Box │
   └─────┘            └──┬──┘
      │ (floating)       │
      ▼                  ▼
   ```

3. **Incomplete Boxes**:
   ```
   ❌ Wrong:           ✅ Correct:
   ┌─────────         ┌─────────┐
   │ Broken │         │Complete │
   └─────────┘        └─────────┘
   ```

#### ASCII Diagram Tools

- **Validator**: `scripts/ascii-validation/reliable-validator.js`
- **Test Cases**: `scripts/ascii-validation/test-cases/`
- **Visual Validator**: `scripts/ascii-validation/visual-validator.js` (for complex diagrams)

The reliable validator enforces proper ASCII diagram rendering by checking:

**1. Box Alignment Consistency**
- All lines in a box structure must have the same length
- Right edge vertical bars (│) must align perfectly
- Detects jagged edges caused by inconsistent line lengths
- Example: Lines that are 61 chars in a 63-char box will be flagged

**2. Structural Integrity**
- Complete box boundaries with all four corners and edges
- No floating or disconnected vertical bars
- Proper corner connections (e.g., ┌ must connect to ─ and │)
- Allows valid tree structures (e.g., └───┐ branch patterns)

**3. Character Encoding Consistency**
- No mixing ASCII (+,-,|) with Unicode (┌,─,│) in same structure
- Validates proper Unicode character sequences

**4. Smart Pattern Recognition**
- Only validates aligned box structures (skips flow diagrams)
- Allows annotations outside boxes (e.g., │ Server │ ◄─── Port 8080)
- Ignores complex diagrams with connections and arrows

The validator has been tested to have:
- High accuracy in detecting real rendering issues (jagged edges, broken boxes)
- <5% false positive rate on valid diagrams
- Fast execution (<50ms per file)
- Correlation with visual rendering verified by ascii:capture tool

Trust the validator results - it accurately identifies diagrams that will render with jagged or misaligned edges while allowing legitimate variations in diagram structure.

### Visual ASCII Verification

When you need to visually verify how an ASCII diagram will render (especially for complex alignment issues), use the visual capture tool:

#### Visual ASCII Capture Tool

Location: `/scripts/visual-ascii-capture.js`

This tool provides visual verification of ASCII diagrams by:
- Extracting ASCII diagrams from markdown files
- Rendering them as PNG images using Playwright
- Providing debug versions with alignment guides
- Analyzing character counts and pixel widths
- Generating screenshots small enough to avoid MCP token limits

**Usage:**
```bash
node scripts/visual-ascii-capture.js <markdown-file> [output-dir]
```

**Example:**
```bash
node scripts/visual-ascii-capture.js Cloud-Providers.md
# Creates:
# - ascii-screenshots/Cloud-Providers-diagram-0.png (visual render)
# - ascii-screenshots/Cloud-Providers-diagram-0-debug.png (with red alignment guide)
```

**Features:**
1. **Automatic Extraction**: Finds all ASCII diagrams in markdown files
2. **Visual Rendering**: Shows exactly how the diagram will appear
3. **Debug Mode**: Red line on right edge shows alignment issues
4. **Analysis Output**: Reports character lengths and pixel widths
5. **MCP-Friendly**: Generates small PNG files that won't exceed token limits

**When to Use:**
- When ASCII validator reports issues but you need visual confirmation
- When fixing complex alignment problems
- When you need to see exactly how a diagram renders
- When terminal rendering isn't showing the full picture

**Output Analysis:**
```
Diagram Analysis:
  Character lengths: 61-64 (variance: 3)
  Visual widths: 513px-538px (variance: 25px)
  Alignment issues: YES

  Line-by-line analysis:
    Line 12: 61 chars (3 short)
    Line 13: 61 chars (3 short)
```

This tool helps avoid the MCP browser token limit issues when trying to verify ASCII diagrams on actual web pages.

### Link Validation Workflow

When working with links:

1. **Check Before Adding**: Verify target pages exist before creating links
2. **Batch Creation**: If adding multiple cross-references, create all target pages first
3. **Use Relative Links**: For wiki internal links, always use relative format without .md
4. **External Links**: For source code, use full GitHub URLs with specific commits/tags when possible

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
- [ ] ASCII diagrams pass validation checks
