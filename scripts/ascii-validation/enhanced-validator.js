#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { chromium } = require('playwright');
const glob = require('glob');

// Enhanced validation rules based on actual rendering behavior
class EnhancedAsciiValidator {
  constructor() {
    this.browser = null;
    this.page = null;
    this.results = [];
  }

  // Initialize browser for visual validation
  async init() {
    this.browser = await chromium.launch({ 
      headless: true,
      args: ['--font-render-hinting=none'] // Consistent font rendering
    });
    this.page = await this.browser.newPage();
    
    // Set up consistent rendering environment
    await this.page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono&display=swap');
          
          body {
            margin: 0;
            padding: 20px;
            background: white;
            font-family: 'JetBrains Mono', 'Consolas', 'Monaco', monospace;
          }
          
          .diagram-wrapper {
            display: inline-block;
            background: #f6f8fa;
            border: 1px solid #d1d5da;
            border-radius: 6px;
            padding: 16px;
            margin: 10px;
          }
          
          pre {
            margin: 0;
            font-family: inherit;
            font-size: 14px;
            line-height: 1.45;
            white-space: pre;
            overflow: visible;
          }
          
          code {
            font-family: inherit;
          }
        </style>
      </head>
      <body>
        <div id="content"></div>
      </body>
      </html>
    `);
  }

  // Enhanced static validation with context awareness
  async validateStatic(content, filePath) {
    const issues = [];
    const lines = content.split('\n');
    let inCodeBlock = false;
    let codeBlockStart = 0;
    let currentDiagram = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNum = i + 1;
      
      // Track code blocks
      if (line.trim() === '```') {
        if (inCodeBlock && currentDiagram.length > 0) {
          // Validate complete diagram
          const diagramIssues = this.validateCompleteDiagram(currentDiagram, codeBlockStart);
          issues.push(...diagramIssues.map(issue => ({
            ...issue,
            file: filePath
          })));
          currentDiagram = [];
        }
        inCodeBlock = !inCodeBlock;
        codeBlockStart = lineNum;
        continue;
      }
      
      if (inCodeBlock) {
        currentDiagram.push({ line, lineNum });
        
        // Individual line checks
        const lineIssues = this.validateLine(line, lineNum, lines[i-1], lines[i+1]);
        issues.push(...lineIssues.map(issue => ({
          ...issue,
          file: filePath
        })));
      }
    }
    
    return issues;
  }

  // Validate individual line with context
  validateLine(line, lineNum, prevLine, nextLine) {
    const issues = [];
    
    // Skip empty lines or non-diagram lines
    if (!this.isDiagramLine(line)) return issues;
    
    // Check for mixed character sets
    if (this.hasMixedCharacters(line)) {
      issues.push({
        line: lineNum,
        type: 'mixed-characters',
        severity: 'error',
        message: 'Mixed ASCII and Unicode box drawing characters',
        suggestion: this.suggestFix(line)
      });
    }
    
    // Check for alignment issues (more lenient)
    const alignmentIssues = this.checkAlignment(line, prevLine, nextLine);
    issues.push(...alignmentIssues);
    
    return issues;
  }

  // Check if line contains diagram elements
  isDiagramLine(line) {
    const diagramChars = /[┌┐└┘│─├┤┬┴┼▲▼◄►+\-|]/;
    return diagramChars.test(line);
  }

  // Check for mixed ASCII/Unicode
  hasMixedCharacters(line) {
    const hasAsciiBox = /[+\-|]/.test(line);
    const hasUnicodeBox = /[┌┐└┘│─├┤┬┴┼]/.test(line);
    
    // Allow ASCII minus in annotations (e.g., "← Port 8080")
    if (hasAsciiBox && hasUnicodeBox) {
      // Check if ASCII chars are part of annotations
      const annotationPattern = /[│┤├]\s*[←→↑↓◄►]\s*[\-\w\s:]+/;
      if (annotationPattern.test(line)) {
        return false; // This is likely an annotation, not mixed box drawing
      }
      return true;
    }
    
    return false;
  }

  // More intelligent alignment checking
  checkAlignment(line, prevLine, nextLine) {
    const issues = [];
    
    // Find vertical bars and check their context
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '│') {
        // Check if this is a continuation of a vertical line
        const above = prevLine ? prevLine[i] : null;
        const below = nextLine ? nextLine[i] : null;
        
        // Valid connections for vertical bars
        const validAbove = ['│', '┌', '┐', '├', '┤', '┬', '┼', '▼'];
        const validBelow = ['│', '└', '┘', '├', '┤', '┴', '┼', '▲'];
        
        // Check for floating vertical bars
        if (above && !validAbove.includes(above) && above !== ' ') {
          // Check if this is part of a table or intentional spacing
          if (!this.isPartOfTable(line, i) && !this.isIntentionalSpacing(line, prevLine, i)) {
            issues.push({
              line: line.lineNum,
              column: i + 1,
              type: 'alignment',
              severity: 'warning',
              message: `Vertical bar may not align properly with content above`
            });
          }
        }
      }
    }
    
    return issues;
  }

  // Check if vertical bar is part of a table structure
  isPartOfTable(line, position) {
    // Tables often have regular spacing patterns
    const tablePattern = /[│├┤┼]/g;
    const matches = [...line.matchAll(tablePattern)];
    if (matches.length < 2) return false;
    
    // Check for regular spacing
    const positions = matches.map(m => m.index);
    const spacings = [];
    for (let i = 1; i < positions.length; i++) {
      spacings.push(positions[i] - positions[i-1]);
    }
    
    // If spacings are regular, likely a table
    const avgSpacing = spacings.reduce((a, b) => a + b, 0) / spacings.length;
    const variance = spacings.reduce((sum, s) => sum + Math.pow(s - avgSpacing, 2), 0) / spacings.length;
    
    return variance < 4; // Allow some variance
  }

  // Check if spacing is intentional (e.g., for annotations)
  isIntentionalSpacing(line, prevLine, position) {
    // Check for annotation patterns
    const afterBar = line.substring(position + 1).trim();
    const annotationIndicators = ['←', '→', '↑', '↓', '<-', '->', '//'];
    
    return annotationIndicators.some(indicator => afterBar.startsWith(indicator));
  }

  // Validate complete diagram structure
  validateCompleteDiagram(diagramLines, startLine) {
    const issues = [];
    
    // Extract just the text
    const diagram = diagramLines.map(d => d.line);
    
    // Check for common structural issues
    if (this.hasUnconnectedBoxes(diagram)) {
      issues.push({
        line: startLine,
        type: 'structure',
        severity: 'warning',
        message: 'Diagram may have unconnected components'
      });
    }
    
    if (this.hasIncompleteBoxes(diagram)) {
      issues.push({
        line: startLine,
        type: 'structure',
        severity: 'error',
        message: 'Diagram contains incomplete box structures'
      });
    }
    
    return issues;
  }

  // Check for unconnected boxes
  hasUnconnectedBoxes(diagram) {
    // Simple heuristic: count boxes and connections
    const boxPattern = /┌[─┬]+┐/g;
    const connectionPattern = /[│├┤┼▲▼◄►]/g;
    
    const boxes = diagram.join('\n').match(boxPattern);
    const connections = diagram.join('\n').match(connectionPattern);
    
    if (boxes && boxes.length > 1 && (!connections || connections.length < boxes.length - 1)) {
      return true;
    }
    
    return false;
  }

  // Check for incomplete boxes
  hasIncompleteBoxes(diagram) {
    const text = diagram.join('\n');
    
    // Check for unmatched corners
    const topLeft = (text.match(/┌/g) || []).length;
    const topRight = (text.match(/┐/g) || []).length;
    const bottomLeft = (text.match(/└/g) || []).length;
    const bottomRight = (text.match(/┘/g) || []).length;
    
    // All corners should be balanced
    return topLeft !== topRight || bottomLeft !== bottomRight || topLeft !== bottomLeft;
  }

  // Suggest fixes for common issues
  suggestFix(line) {
    let fixed = line;
    
    // Replace ASCII with Unicode
    fixed = fixed.replace(/\+/g, (match, offset) => {
      // Determine correct Unicode character based on context
      const before = line[offset - 1] || ' ';
      const after = line[offset + 1] || ' ';
      const above = ' '; // Would need previous line
      const below = ' '; // Would need next line
      
      if (before === '-' && after === '-') return '┼';
      if (before === '-') return '├';
      if (after === '-') return '┤';
      return '┌'; // Default to corner
    });
    
    fixed = fixed.replace(/-/g, '─');
    fixed = fixed.replace(/\|/g, '│');
    
    return fixed;
  }

  // Visual validation using Playwright
  async validateVisual(diagramText, metadata = {}) {
    // Render the diagram
    await this.page.evaluate((text) => {
      document.getElementById('content').innerHTML = `
        <div class="diagram-wrapper">
          <pre><code>${text}</code></pre>
        </div>
      `;
    }, diagramText);
    
    // Wait for fonts to load
    await this.page.waitForTimeout(100);
    
    // Take screenshot
    const element = await this.page.$('.diagram-wrapper');
    const screenshot = await element.screenshot();
    
    // Analyze visual rendering
    const analysis = await this.analyzeVisualRendering(screenshot, diagramText);
    
    return {
      ...metadata,
      screenshot,
      visual: analysis
    };
  }

  // Analyze visual rendering for issues
  async analyzeVisualRendering(screenshot, diagramText) {
    // For now, we'll implement basic checks
    // In a full implementation, this would use image analysis
    
    const issues = [];
    
    // Check for rendering artifacts
    // This is a placeholder for actual visual analysis
    const hasRenderingIssues = false;
    
    if (hasRenderingIssues) {
      issues.push({
        type: 'visual',
        severity: 'warning',
        message: 'Diagram may have rendering issues in some fonts'
      });
    }
    
    return {
      valid: issues.length === 0,
      issues,
      confidence: 0.95 // Placeholder confidence score
    };
  }

  // Combined validation
  async validateDiagram(content, filePath) {
    // Extract diagrams from content
    const diagrams = this.extractDiagrams(content);
    const results = [];
    
    for (const diagram of diagrams) {
      // Static validation
      const staticIssues = await this.validateStatic(diagram.text, filePath);
      
      // Visual validation
      const visualResult = await this.validateVisual(diagram.text, {
        file: filePath,
        line: diagram.startLine
      });
      
      // Combine results
      results.push({
        file: filePath,
        startLine: diagram.startLine,
        endLine: diagram.endLine,
        static: {
          valid: staticIssues.length === 0,
          issues: staticIssues
        },
        visual: visualResult.visual,
        overall: {
          valid: staticIssues.length === 0 && visualResult.visual.valid,
          confidence: this.calculateConfidence(staticIssues, visualResult.visual)
        }
      });
    }
    
    return results;
  }

  // Extract diagrams from markdown content
  extractDiagrams(content) {
    const diagrams = [];
    const lines = content.split('\n');
    let inCodeBlock = false;
    let currentDiagram = [];
    let startLine = 0;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (line.trim() === '```') {
        if (inCodeBlock && currentDiagram.length > 0) {
          const diagramText = currentDiagram.join('\n');
          if (this.looksLikeAsciiDiagram(diagramText)) {
            diagrams.push({
              text: diagramText,
              startLine,
              endLine: i
            });
          }
          currentDiagram = [];
        }
        inCodeBlock = !inCodeBlock;
        startLine = i + 1;
      } else if (inCodeBlock) {
        currentDiagram.push(line);
      }
    }
    
    return diagrams;
  }

  // Check if text looks like an ASCII diagram
  looksLikeAsciiDiagram(text) {
    const boxChars = /[┌┐└┘│─├┤┬┴┼]/;
    const arrows = /[▲▼◄►←→↑↓]/;
    const asciiBox = /[+\-|]/;
    
    return boxChars.test(text) || arrows.test(text) || 
           (asciiBox.test(text) && text.includes('+--'));
  }

  // Calculate overall confidence score
  calculateConfidence(staticIssues, visualAnalysis) {
    let confidence = 1.0;
    
    // Reduce confidence for each issue
    staticIssues.forEach(issue => {
      if (issue.severity === 'error') confidence -= 0.2;
      if (issue.severity === 'warning') confidence -= 0.1;
    });
    
    visualAnalysis.issues.forEach(issue => {
      if (issue.severity === 'error') confidence -= 0.15;
      if (issue.severity === 'warning') confidence -= 0.05;
    });
    
    return Math.max(0, Math.min(1, confidence));
  }

  // Generate report
  generateReport(allResults) {
    const report = {
      timestamp: new Date().toISOString(),
      summary: {
        totalFiles: allResults.length,
        totalDiagrams: allResults.reduce((sum, r) => sum + r.diagrams.length, 0),
        validDiagrams: 0,
        invalidDiagrams: 0,
        warnings: 0
      },
      files: allResults
    };
    
    // Calculate summary statistics
    allResults.forEach(fileResult => {
      fileResult.diagrams.forEach(diagram => {
        if (diagram.overall.valid) {
          report.summary.validDiagrams++;
        } else {
          report.summary.invalidDiagrams++;
        }
        
        const warningCount = 
          diagram.static.issues.filter(i => i.severity === 'warning').length +
          diagram.visual.issues.filter(i => i.severity === 'warning').length;
        
        report.summary.warnings += warningCount;
      });
    });
    
    return report;
  }

  // Clean up
  async cleanup() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

// Main execution
async function main() {
  const validator = new EnhancedAsciiValidator();
  
  try {
    await validator.init();
    
    // Get files to validate
    const files = process.argv.slice(2);
    let targetFiles = [];
    
    if (files.length === 0) {
      // Default to all markdown files
      targetFiles = glob.sync('**/*.md', {
        ignore: ['node_modules/**', '.git/**']
      });
    } else {
      targetFiles = files;
    }
    
    console.log(`Validating ${targetFiles.length} files...\n`);
    
    const allResults = [];
    
    for (const file of targetFiles) {
      console.log(`Checking ${file}...`);
      const content = await fs.readFile(file, 'utf8');
      const results = await validator.validateDiagram(content, file);
      
      if (results.length > 0) {
        allResults.push({
          file,
          diagrams: results
        });
        
        // Print results
        results.forEach(result => {
          if (!result.overall.valid) {
            console.log(`  ❌ Diagram at line ${result.startLine}: ${result.static.issues.length} static issues, ${result.visual.issues.length} visual issues`);
            
            // Show first few issues
            const issuesToShow = [...result.static.issues, ...result.visual.issues].slice(0, 3);
            issuesToShow.forEach(issue => {
              console.log(`     - ${issue.message}`);
            });
          } else {
            console.log(`  ✅ Diagram at line ${result.startLine}: Valid (confidence: ${(result.overall.confidence * 100).toFixed(0)}%)`);
          }
        });
      }
    }
    
    // Generate report
    const report = validator.generateReport(allResults);
    await fs.writeFile(
      'scripts/ascii-validation/validation-report.json',
      JSON.stringify(report, null, 2)
    );
    
    console.log('\n' + '='.repeat(50));
    console.log('Summary:');
    console.log(`  Total diagrams: ${report.summary.totalDiagrams}`);
    console.log(`  Valid: ${report.summary.validDiagrams}`);
    console.log(`  Invalid: ${report.summary.invalidDiagrams}`);
    console.log(`  Warnings: ${report.summary.warnings}`);
    
    // Exit with error if invalid diagrams found
    process.exit(report.summary.invalidDiagrams > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('Validation error:', error);
    process.exit(1);
  } finally {
    await validator.cleanup();
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = { EnhancedAsciiValidator };