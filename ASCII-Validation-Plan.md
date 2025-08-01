# ASCII Diagram Validation Plan

## Objective
Create a reliable validation system that can identify ASCII diagrams that will render correctly vs incorrectly, allowing Claude to trust the validation results when creating or modifying diagrams.

## Current State Analysis

### Existing Tools
1. **Static Validator** (`check-ascii-diagrams.js`)
   - Checks for mixed ASCII/Unicode characters
   - Validates box corner connections
   - Checks vertical alignment
   - Identifies ASCII-style diagrams that should use Unicode

2. **Visual Validator** (`visual-validator.js`)
   - Uses Playwright to render diagrams
   - Takes screenshots for visual inspection
   - Framework exists but visual analysis not implemented

### Current Issues
- Static validator is overly strict (29 issues found)
- No actual visual validation of rendering
- False positives for valid diagrams
- No clear guidelines for what constitutes "correct"

## Implementation Plan

### Phase 1: Define Success Criteria
1. **Visual Correctness**
   - Lines connect properly without gaps
   - Corners align correctly
   - Text within boxes is readable
   - Arrows point in intended direction

2. **Technical Correctness**
   - Consistent character encoding (Unicode box-drawing)
   - Proper alignment in monospace fonts
   - Works in common Markdown renderers (GitHub, VS Code, browsers)

### Phase 2: Create Comprehensive Test Suite

#### Test Categories
1. **Known Good Diagrams**
   - Simple boxes
   - Connected components
   - Flow diagrams with arrows
   - Nested structures
   - Complex architectures

2. **Known Bad Diagrams**
   - Mixed ASCII/Unicode
   - Misaligned connections
   - Broken corners
   - Floating elements

3. **Edge Cases**
   - Arrows with text
   - Diagonal connections
   - ASCII art mixed with boxes
   - Wide spacing

### Phase 3: Enhance Static Validation

1. **Reduce False Positives**
   - Allow arrows (`-->`, `<--`, `v`, `^`) in diagrams
   - Permit annotations with proper spacing
   - Support common patterns (e.g., `│ <-- text`)

2. **Add Pattern Recognition**
   - Identify diagram types (flowchart, architecture, etc.)
   - Apply type-specific rules
   - Validate structural integrity

3. **Provide Fix Suggestions**
   - Suggest Unicode replacements for ASCII
   - Recommend alignment corrections
   - Offer complete diagram fixes

### Phase 4: Implement Visual Validation

1. **Rendering Tests**
   - Screenshot each diagram
   - Compare against reference images
   - Use multiple fonts/renderers

2. **Visual Analysis**
   - Edge detection for line continuity
   - OCR for text readability
   - Pattern matching for common issues

3. **Automated Scoring**
   - Line connectivity score
   - Alignment score
   - Overall visual quality score

### Phase 5: Create Unified Validator

1. **Combined Analysis**
   ```javascript
   {
     static: { valid: boolean, issues: [], score: 0-100 },
     visual: { valid: boolean, issues: [], score: 0-100 },
     overall: { valid: boolean, confidence: 0-100 },
     fixes: { suggested: [], automatic: boolean }
   }
   ```

2. **Confidence Scoring**
   - High confidence: Both validators agree
   - Medium confidence: Minor disagreements
   - Low confidence: Major disagreements

3. **Fix Generation**
   - Automatic fixes for high-confidence issues
   - Manual review for low-confidence issues

### Phase 6: Integration & Documentation

1. **CI/CD Integration**
   - Pre-commit hooks
   - PR validation
   - Automated fix suggestions

2. **Claude Guidelines**
   - Best practices document
   - Common patterns library
   - Visual examples

3. **Interactive Tools**
   - Web-based diagram validator
   - VS Code extension
   - Real-time preview

## Success Metrics

1. **Accuracy**
   - 95%+ agreement with human reviewers
   - <5% false positive rate
   - <1% false negative rate

2. **Performance**
   - <100ms per diagram (static)
   - <500ms per diagram (visual)
   - Batch processing capability

3. **Usability**
   - Clear error messages
   - Actionable fix suggestions
   - Easy integration

## Timeline

- **Week 1**: Test suite creation & static validator improvements
- **Week 2**: Visual validation implementation
- **Week 3**: Unified validator & fix generation
- **Week 4**: Documentation & integration

## Deliverables

1. **Enhanced Validation Script**
   - Reliable detection of rendering issues
   - Minimal false positives
   - Clear, actionable output

2. **Test Suite**
   - 50+ validated test cases
   - Reference screenshots
   - Performance benchmarks

3. **Documentation**
   - ASCII diagram best practices
   - Common patterns library
   - Integration guide

4. **Tools**
   - CLI validator
   - Web interface
   - VS Code extension (optional)

This plan will ensure Claude can confidently create ASCII diagrams that render correctly across different platforms.