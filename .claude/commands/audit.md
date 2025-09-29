# Wiki Audit Plan for System Agent Documentation

## Overview

This document provides a systematic, repeatable process for auditing the System Agent wiki to ensure correctness, consistency, navigability, and compliance with stated policies. The audit is designed to be thorough yet efficient, with clear steps and validation criteria.

## Pre-Audit Setup

### 1. Environment Preparation

```bash
# Navigate to wiki repository
cd ~/am/system-agent-wiki

# Ensure latest wiki content
git pull

# Navigate to system-agent repository
cd ~/am/system-agent
git pull

# Record current commit hash for reference validation
SYSTEM_AGENT_COMMIT=$(git rev-parse HEAD)
echo "Auditing against system-agent commit: $SYSTEM_AGENT_COMMIT"

# Return to wiki directory
cd ~/am/system-agent-wiki
```

### 2. Tool Validation

```bash
# Verify all audit tools are working
npm run check:all
npm run analyze:structure
npm run check:code-links

# Document any pre-existing issues for baseline
npm run analyze:structure > audit-baseline.txt
```

## Phase 1: Structural Integrity (30 minutes)

### 1.1 Navigation Structure Audit

**Objective**: Ensure wiki is easily navigable and all pages are discoverable.

```bash
# Generate structure report
npm run analyze:structure
```

**Checklist**:
- [ ] All pages listed in `Home.md` exist
- [ ] No orphaned pages (every page linked from at least one other)
- [ ] No broken internal links
- [ ] Logical grouping of related topics
- [ ] Clear hierarchy (max 3 levels deep)

**Actions**:
- Document orphaned pages that need linking
- List broken links requiring fixes
- Note navigation improvements needed

### 1.2 Cross-Reference Validation

**Objective**: Ensure bidirectional linking and proper cross-references.

**Manual Review**:
1. For each major topic area in `Home.md`:
   - Verify "Related" or "Next Steps" sections exist
   - Check bidirectional links (if A links to B, B should reference A)
   - Validate section-specific links work

**Common Issues to Check**:
- Links using `.md` extension (incorrect for wiki)
- Links to non-existent anchors
- Circular reference chains without escape

## Phase 2: Content Accuracy (2-3 hours)

### 2.1 Code Reference Validation

**Objective**: Ensure all code examples and references are accurate.

```bash
# Check all code links are using permalinks
npm run check:code-links

# If outdated links found, update them
npm run update:code-links
```

**Manual Validation** (sample 20% of pages with code):
1. Select pages with significant code examples
2. For each code block:
   - [ ] Has source permalink with commit hash
   - [ ] Line numbers match actual code
   - [ ] Code example is complete and correct
   - [ ] No sensitive information exposed

### 2.2 Technical Accuracy Audit

**Objective**: Verify technical information matches implementation.

**High-Priority Pages** (check these first):
1. `Architecture-Overview.md`
2. `Metrics-Pipeline-Architecture.md`
3. `Configuration-Guide.md`
4. `API-Reference.md`
5. All collector documentation in `Collectors/`

**For Each Page**:
```bash
# Compare with actual implementation
cd ~/am/system-agent

# For configuration documentation
grep -r "type.*Config" pkg/ | head -20
# Compare with Configuration-Guide.md

# For metrics documentation
grep -r "MetricType" pkg/performance/types.go
# Compare with documented metric types

# For API documentation
grep -r "proto.*service" api/
# Compare with API-Reference.md
```

**Validation Criteria**:
- [ ] Field names match code exactly
- [ ] Data types are correct
- [ ] Default values are accurate
- [ ] Required vs optional fields correct
- [ ] Environment variables documented correctly
- [ ] Version compatibility notes present where needed

### 2.3 Collector Documentation Audit

**Objective**: Ensure each collector is accurately documented.

```bash
# List all collectors in code
cd ~/am/system-agent
find pkg/performance/collectors -name "*.go" -not -name "*_test.go" | sort

# Compare with wiki
cd ~/am/system-agent-wiki
ls Collectors/*.md | sort
```

**For Each Collector**:
- [ ] MetricType value matches code
- [ ] Collected fields match struct definition
- [ ] Data sources (/proc, /sys paths) are correct
- [ ] Platform requirements documented
- [ ] Known limitations listed

## Phase 3: Compliance Validation (1 hour)

### 3.1 Policy Compliance

**Objective**: Ensure all documentation follows stated policies in CLAUDE.md.

**Code Link Policy**:
```bash
# Automated check
npm run check:code-links

# Manual spot check - verify format
# ✓ Code blocks have: #L<start>-L<end>
# ✓ File refs can omit line numbers
# ✓ All use commit hash, not main/master
```

**Documentation Standards**:
- [ ] Standard structure followed (Overview, Technical Details, Examples, etc.)
- [ ] Proper syntax highlighting tags used
- [ ] Cross-references use correct format
- [ ] No unnecessary emojis
- [ ] No historical change notes (see Current State Policy below)

**Current State Policy**:
The wiki documents the CURRENT state of the system, not its history:
- [ ] No "previously known as" or "formerly called" references
- [ ] No "renamed from" or "changed from" notes
- [ ] No migration guides for old versions (unless explicitly needed)
- [ ] No changelog-style content in main documentation
- [ ] Remove any "In v1.0..." or "Before version X..." unless critical

Examples to avoid:
- ❌ "The Performance Manager (previously Hardware Manager)..."
- ❌ "This field was renamed from cpu_usage to cpu_percent"
- ❌ "BlorpManager was renamed from BlorpsManager"
- ✅ "The Performance Manager coordinates collector lifecycle"
- ✅ "The cpu_percent field indicates CPU utilization"

### 3.2 Style and Formatting

```bash
# Automated formatting check
npm run lint:markdown

# Fix auto-fixable issues
npm run lint:markdown:fix

# Check terminology consistency (if Vale configured)
npm run lint:vale
```

**Manual Review**:
- [ ] Consistent terminology (System Agent, not system-agent in prose)
- [ ] Consistent capitalization (Kubernetes, gRPC, eBPF)
- [ ] No informal language in technical sections
- [ ] Clear WIP/Draft markings where applicable

## Phase 4: Functional Validation (1 hour)

### 4.1 Diagram Validation

```bash
# Check all Mermaid diagrams render
npm run check:mermaid

# For failed diagrams, check individually
npm run check:mermaid:single <filename>
```

**Manual Validation**:
- Open key architecture diagrams in Mermaid live editor
- Verify accuracy of data flows
- Check component names match current architecture

### 4.2 External Link Validation

```bash
# Check all external links
npm run check:links

# For rate-limited sites, check manually
```

**Priority External Links**:
- GitHub source references
- Kubernetes documentation
- OpenTelemetry specifications
- Cloud provider documentation

### 4.3 Example Validation

**Objective**: Ensure examples work as documented.

**Sample Testing** (test 10% of examples):
1. Configuration examples:
   ```bash
   # Copy example config from wiki
   # Validate YAML syntax
   # Check against schema if available
   ```

2. Code examples:
   ```bash
   # For Go examples, create test file
   # Verify compilation
   ```

## Phase 5: Completeness Check (30 minutes)

### 5.1 Coverage Assessment

**Objective**: Identify gaps in documentation.

```bash
# Compare code components with documentation
cd ~/am/system-agent

# List major packages
find pkg -type d -maxdepth 2 | sort

# Check each has corresponding documentation
```

**Coverage Checklist**:
- [ ] All public APIs documented
- [ ] All collectors documented
- [ ] All providers documented
- [ ] All configuration options documented
- [ ] Deployment scenarios covered
- [ ] Troubleshooting guide comprehensive

### 5.2 WIP/Draft Status

**Objective**: Ensure incomplete pages are properly marked.

```bash
# Find WIP markers
grep -r "Work in Progress" *.md
grep -r "TODO" *.md
grep -r "DRAFT" *.md
```

**Requirements**:
- [ ] All incomplete pages have WIP warning
- [ ] TODOs are tracked in issues
- [ ] No placeholder content without warning

## Phase 6: Report Generation (30 minutes)

### 6.1 Issue Documentation

Create `AUDIT-REPORT-[DATE].md` with:

```markdown
# Wiki Audit Report - [DATE]

## Summary
- Total pages audited: X
- Critical issues found: Y
- Improvements identified: Z

## Critical Issues (Incorrect Information)
1. [Page]: [Issue description]
   - Current: [incorrect info]
   - Should be: [correct info]
   - Source: [code reference]

## Broken References
1. [Page]: [Broken link]
   - Target: [missing page/section]
   - Fix: [create page/update link]

## Outdated Code Links
[Generated from npm run check:code-links]

## Navigation Issues
[From npm run analyze:structure]

## Compliance Violations
1. Code blocks without source links:
   - [Page]: [Line numbers]

2. Incorrect link format:
   - [Page]: Uses .md extension

## Improvement Opportunities
1. Missing documentation:
   - [Component]: No documentation exists

2. Incomplete sections:
   - [Page]: [Section] needs expansion

## Action Items
### Priority 1 (Critical - Fix Immediately)
- [ ] Fix incorrect metric types in [Pages]
- [ ] Update broken API references

### Priority 2 (Important - Fix This Week)
- [ ] Update outdated code links
- [ ] Fix broken internal links

### Priority 3 (Nice to Have - Backlog)
- [ ] Expand examples in [Pages]
- [ ] Add diagrams to [Pages]
```

### 6.2 Tracking and Follow-up

```bash
# Create GitHub issues for each priority 1 item
# Tag with 'documentation' and 'bug' labels

# Create single tracking issue for priority 2/3 items
# Tag with 'documentation' and 'enhancement' labels
```

## Automation Opportunities

### Create Audit Script

```bash
#!/bin/bash
# save as scripts/audit-wiki.sh

echo "=== Wiki Audit Starting ==="
date

echo -e "\n=== Phase 1: Structure ==="
npm run analyze:structure

echo -e "\n=== Phase 2: Code Links ==="
npm run check:code-links

echo -e "\n=== Phase 3: Formatting ==="
npm run lint:markdown

echo -e "\n=== Phase 4: Links ==="
npm run check:links

echo -e "\n=== Phase 5: Diagrams ==="
npm run check:mermaid

echo -e "\n=== Generating Report ==="
# Compile results into report

echo "=== Audit Complete ==="
```

## Recommended Audit Schedule

### Weekly (15 minutes)
- Run automated checks
- Fix any broken links
- Update code links if needed

### Monthly (2 hours)
- Full Phase 1-3 audit
- Update high-traffic pages
- Address priority 2 issues

### Quarterly (4 hours)
- Complete all phases
- Deep dive on accuracy
- Plan improvements
- Update this audit plan

## Success Criteria

An audit is successful when:

1. **No Critical Issues**: Zero incorrect technical information
2. **Navigation Works**: All links functional, no orphaned pages
3. **Code Accuracy**: All code references use permalinks with correct line numbers
4. **Compliance**: Follows all policies in CLAUDE.md
5. **Clarity**: New users can navigate and understand within 5 minutes
6. **Completeness**: All public APIs and major features documented

## Continuous Improvement

After each audit:
1. Update this plan with new checks discovered
2. Add problematic patterns to automated tools
3. Refine time estimates based on actual duration
4. Document common issues for prevention

## Quick Audit Checklist

For rapid validation (30 minutes):

```bash
# 1. Structure
npm run analyze:structure
# Fix any broken links immediately

# 2. Code links
npm run check:code-links
# Update if needed

# 3. Format
npm run lint:markdown:fix
# Auto-fix formatting

# 4. Critical pages spot check
# - Architecture-Overview.md
# - Configuration-Guide.md
# - Home.md navigation

# 5. Report issues found
echo "Quick audit: X issues found, Y fixed" >> AUDIT-LOG.md
```

---

This audit plan is designed to be systematic, repeatable, and efficient. Adjust phases and time estimates based on wiki size and team resources.