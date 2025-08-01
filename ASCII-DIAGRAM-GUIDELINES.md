# ASCII Diagram Guidelines

This document contains comprehensive guidelines for creating, validating, and maintaining ASCII diagrams in the System Agent documentation wiki.

## Overview

ASCII diagrams are used throughout the System Agent documentation to visualize system architecture, component relationships, and data flow. This guide ensures consistency and quality across all diagrams.

## Tool Support

### ASCII Diagram Checker
The repository includes an ASCII Diagram Checker that validates ASCII box-drawing diagrams for alignment and character issues.

**Usage:**
```bash
# Check ASCII diagrams after editing them
npm run check:ascii

# Check specific file
npm run check:ascii your-file.md

# Check all markdown files
npm run check:ascii **/*.md
```

## ASCII Diagram Validation Workflow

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

## Creating Valid ASCII Diagrams

When creating ASCII diagrams in documentation, follow these strict guidelines to ensure they render correctly and pass validation.

### Use Unicode Box Drawing Characters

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
- Arrows: `-->` `<--` (horizontal) `^` `v` `|` (vertical)

### Common Patterns

**Basic Box:**
```
┌─────────────┐
│   Content   │
└─────────────┘
```

**Connected Boxes:**
```
┌─────────┐     ┌─────────┐
│  Box A  │---->│  Box B  │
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

## Validation Rules

The ASCII validator (`scripts/ascii-validation/corrected-validator.js`) checks for:

1. **Line Length Consistency**: All lines in a box diagram must have the same width
2. **Box Alignment**: Prevents jagged edges by ensuring consistent character counts
3. **Character Set**: Detects Unicode box-drawing characters (┌┐└┘│─├┤┬┴┼)

## Critical ASCII Diagram Guidelines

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

5. **Use Only ASCII Arrows**
   - Horizontal: `-->` (right), `<--` (left)
   - Vertical: `v` (down), `^` (up), `|` (connection)
   - Never use Unicode arrows (▲▼◄►→←↑↓) - they cause validation issues

## Common Pitfalls and Solutions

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

## Acceptable Patterns

These are valid and won't trigger warnings:

- **Annotations**: `│ Server │ <-- Port 8080` (simple ASCII arrows only)
- **Tree Branches**: `└─── ┌─────┐` (separate boxes on same line)
- **Spacing**: Vertical bars with intentional gaps for layout

## Common Mistakes to Avoid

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
      v                  v
   ```

3. **Incomplete Boxes**:
   ```
   ❌ Wrong:           ✅ Correct:
   ┌─────────         ┌─────────┐
   │ Broken │         │Complete │
   └─────────┘        └─────────┘
   ```

## ASCII Diagram Tools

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
- Allows annotations outside boxes (e.g., │ Server │ <--- Port 8080)
- Ignores complex diagrams with connections and arrows

The validator has been tested to have:
- High accuracy in detecting real rendering issues (jagged edges, broken boxes)
- <5% false positive rate on valid diagrams
- Fast execution (<50ms per file)
- Correlation with visual rendering verified by ascii:capture tool

Trust the validator results - it accurately identifies diagrams that will render with jagged or misaligned edges while allowing legitimate variations in diagram structure.

## Visual ASCII Verification

When you need to visually verify how an ASCII diagram will render (especially for complex alignment issues), use the visual capture tool:

### Visual ASCII Capture Tool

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

## Architecture Documentation Standards

When including ASCII diagrams in architecture documentation:

- Use ASCII diagrams for system architecture
- Include both high-level and detailed component views
- Show data flow with clear directional indicators
- Reference actual code paths and interfaces

## Integration with Documentation Workflow

### Before Committing

ASCII diagrams must pass validation as part of the documentation review checklist:

- [ ] ASCII diagrams pass validation checks
- [ ] All diagrams render correctly in monospace font
- [ ] Consistent character usage throughout
- [ ] No mixed ASCII/Unicode in same structure
- [ ] Proper alignment and spacing

### During Development

```bash
# Fix formatting as you work
npm run lint:markdown:fix

# Check ASCII diagrams after editing them
npm run check:ascii
```

### Tool Integration

The ASCII diagram checker is integrated into the comprehensive documentation validation suite:

```bash
# Final validation - all checks must pass
npm run check:all
```

## Best Practices Summary

1. **Always use Unicode box-drawing characters** for consistency
2. **Maintain exact character counts** for all lines in a structure
3. **Size boxes appropriately** for their content
4. **Test frequently** with the validator during creation
5. **Use visual verification** for complex alignment issues
6. **Follow established patterns** from existing diagrams
7. **Document any exceptions** or special cases

By following these guidelines, you ensure that ASCII diagrams in the System Agent documentation are clear, consistent, and properly rendered across all viewing platforms.