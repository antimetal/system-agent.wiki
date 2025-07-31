#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { chromium } = require('playwright');

/**
 * Reliable ASCII Diagram Validator
 * 
 * This validator focuses on catching real rendering issues while minimizing false positives.
 * It validates that ASCII diagrams will render correctly across different platforms.
 */

class ReliableAsciiValidator {
  constructor() {
    this.issues = [];
    this.browser = null;
    this.page = null;
  }

  async init() {
    this.browser = await chromium.launch({ headless: true });
    this.page = await this.browser.newPage();
  }

  async validateFile(filePath) {
    const content = await fs.readFile(filePath, 'utf8');
    const fileIssues = [];
    
    // Extract and validate each diagram
    const diagrams = this.extractDiagrams(content);
    
    for (const diagram of diagrams) {
      const issues = await this.validateDiagram(diagram.text, diagram.startLine);
      fileIssues.push(...issues.map(issue => ({
        ...issue,
        file: filePath
      })));
    }
    
    return fileIssues;
  }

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
          const text = currentDiagram.join('\n');
          if (this.looksLikeAsciiDiagram(text)) {
            diagrams.push({ text, startLine, endLine: i });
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

  looksLikeAsciiDiagram(text) {
    // Check for box drawing characters or ASCII art
    return /[┌┐└┘│─├┤┬┴┼+\-|]/.test(text) && 
           (text.includes('┌') || text.includes('+--') || text.includes('│'));
  }

  async validateDiagram(diagramText, startLine) {
    const issues = [];
    const lines = diagramText.split('\n');
    
    // 1. Check for critical structural issues
    issues.push(...this.checkStructuralIntegrity(lines, startLine));
    
    // 2. Check for character encoding issues
    issues.push(...this.checkCharacterEncoding(lines, startLine));
    
    // 3. Check for alignment issues that affect rendering
    issues.push(...this.checkCriticalAlignment(lines, startLine));
    
    // 4. Visual validation if needed
    if (issues.length === 0 && this.needsVisualValidation(diagramText)) {
      const visualIssues = await this.validateVisually(diagramText, startLine);
      issues.push(...visualIssues);
    }
    
    return issues;
  }

  checkStructuralIntegrity(lines, startLine) {
    const issues = [];
    
    // Check for obviously broken patterns instead of counting corners
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for incomplete box lines (box not closed)
      if (line.match(/┌[─┬]*$/)) {
        issues.push({
          line: startLine + i + 1,
          type: 'structure',
          severity: 'error',
          message: 'Incomplete box - missing right side'
        });
      }
      
      if (line.match(/^[─┴]*┘/)) {
        issues.push({
          line: startLine + i + 1,
          type: 'structure',
          severity: 'error',
          message: 'Incomplete box - missing left side'
        });
      }
      
      // Check for wrong corner usage (same box)
      // Only flag if corners are directly connected (part of same box)
      if (line.match(/└─*┐|┌─*┘/)) {
        issues.push({
          line: startLine + i + 1,
          type: 'structure',
          severity: 'error',
          message: 'Wrong corner characters - invalid box structure'
        });
      }
    }
    
    // Check for floating elements
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const prevLine = lines[i - 1] || '';
      const nextLine = lines[i + 1] || '';
      
      // Check for floating vertical bars
      const verticalBars = [...line.matchAll(/│/g)];
      for (const match of verticalBars) {
        const col = match.index;
        const above = prevLine[col] || ' ';
        const below = nextLine[col] || ' ';
        
        // A vertical bar should connect to something above or below
        const validConnections = ['│', '┌', '┐', '└', '┘', '├', '┤', '┬', '┴', '┼', '▲', '▼'];
        
        if (!validConnections.includes(above) && !validConnections.includes(below) &&
            above !== ' ' && below !== ' ') {
          // Check if this is an intentional gap (e.g., for annotations)
          if (!this.isIntentionalGap(line, col, prevLine, nextLine)) {
            issues.push({
              line: startLine + i + 1,
              column: col + 1,
              type: 'alignment',
              severity: 'error',
              message: 'Floating vertical bar - not connected properly'
            });
          }
        }
      }
    }
    
    return issues;
  }

  checkCharacterEncoding(lines, startLine) {
    const issues = [];
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Check for truly mixed character sets (not annotations)
      if (this.hasMixedBoxDrawing(line)) {
        issues.push({
          line: startLine + i + 1,
          type: 'encoding',
          severity: 'error',
          message: 'Mixed ASCII and Unicode box drawing characters'
        });
      }
      
      // Check for broken Unicode sequences
      if (this.hasBrokenUnicode(line)) {
        issues.push({
          line: startLine + i + 1,
          type: 'encoding',
          severity: 'error',
          message: 'Broken Unicode character sequence'
        });
      }
    }
    
    return issues;
  }

  hasMixedBoxDrawing(line) {
    // Extract only the box drawing parts (not annotations)
    const boxParts = this.extractBoxParts(line);
    
    const hasAsciiBox = /[+\-|]/.test(boxParts);
    const hasUnicodeBox = /[┌┐└┘│─├┤┬┴┼]/.test(boxParts);
    
    // Only flag if we have both in actual box drawing (not annotations)
    if (hasAsciiBox && hasUnicodeBox) {
      // Additional check: ASCII + or - next to Unicode box chars
      if (/[+\-][┌┐└┘│├┤┬┴┼]|[┌┐└┘│├┤┬┴┼][+\-]/.test(boxParts)) {
        return true;
      }
    }
    
    return false;
  }

  extractBoxParts(line) {
    // Remove annotations and trailing comments
    let boxParts = line;
    
    // Remove arrow annotations (e.g., "← Port 8080")
    boxParts = boxParts.replace(/[←→↑↓◄►]\s*[^│┤├┐┌┘└─┬┴┼]*/g, '');
    
    // Remove trailing comments after boxes
    boxParts = boxParts.replace(/(\s{2,}|$)\/\/.*$/, '');
    boxParts = boxParts.replace(/(\s{2,}|$)#.*$/, '');
    
    return boxParts;
  }

  hasBrokenUnicode(line) {
    // Check for common broken Unicode patterns
    const brokenPatterns = [
      /┌[^─┬]/,  // Top-left corner not followed by horizontal line
      /[^─┬]┐/,  // Top-right corner not preceded by horizontal line
      /└[^─┴]/,  // Bottom-left corner not followed by horizontal line
      /[^─┴]┘/,  // Bottom-right corner not preceded by horizontal line
      /─[+\-]─/, // ASCII characters breaking Unicode lines
      /│[|]│/,   // ASCII pipe breaking Unicode vertical
    ];
    
    return brokenPatterns.some(pattern => pattern.test(line));
  }

  checkCriticalAlignment(lines, startLine) {
    const issues = [];
    
    // Build a 2D grid for easier analysis
    const grid = lines.map(line => line.split(''));
    const maxWidth = Math.max(...lines.map(l => l.length));
    
    // Pad lines to same width
    grid.forEach(row => {
      while (row.length < maxWidth) row.push(' ');
    });
    
    // Check vertical line continuity
    for (let col = 0; col < maxWidth; col++) {
      let inVerticalLine = false;
      let lineStartRow = -1;
      
      for (let row = 0; row < grid.length; row++) {
        const char = grid[row][col];
        const isVertical = char === '│' || char === '├' || char === '┤';
        
        if (isVertical && !inVerticalLine) {
          inVerticalLine = true;
          lineStartRow = row;
        } else if (inVerticalLine && !isVertical && char !== ' ') {
          // Check if this is a valid termination
          const validTermination = ['─', '┬', '┴', '┼', '└', '┘', '▲', '▼'].includes(char);
          
          if (!validTermination && row - lineStartRow > 1) {
            issues.push({
              line: startLine + row + 1,
              column: col + 1,
              type: 'alignment',
              severity: 'warning',
              message: 'Broken vertical line'
            });
          }
          
          inVerticalLine = false;
        }
      }
    }
    
    return issues;
  }

  isIntentionalGap(line, col, prevLine, nextLine) {
    // Check for common annotation patterns
    const afterBar = line.substring(col + 1).trim();
    
    // Annotations often start with arrows or descriptive text
    if (/^[←→↑↓◄►<\-]/.test(afterBar)) {
      return true;
    }
    
    // Check if this is part of a label or description
    if (/^(Port|API|HTTP|WebSocket|gRPC)/i.test(afterBar)) {
      return true;
    }
    
    // Check if surrounded by spaces (likely intentional spacing)
    const context = line.substring(Math.max(0, col - 2), col + 3);
    if (context.match(/\s{2,}│\s{2,}/)) {
      return true;
    }
    
    return false;
  }

  needsVisualValidation(diagramText) {
    // Complex diagrams benefit from visual validation
    const complexity = {
      lines: diagramText.split('\n').length,
      boxes: (diagramText.match(/┌/g) || []).length,
      connections: (diagramText.match(/[├┤┬┴┼]/g) || []).length
    };
    
    return complexity.lines > 10 || complexity.boxes > 2 || complexity.connections > 4;
  }

  async validateVisually(diagramText, startLine) {
    // Set up page with diagram
    await this.page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { 
            font-family: 'Courier New', monospace; 
            font-size: 14px;
            line-height: 1.2;
            white-space: pre;
          }
          #diagram { 
            background: #f5f5f5; 
            padding: 10px;
            display: inline-block;
          }
        </style>
      </head>
      <body>
        <div id="diagram">${this.escapeHtml(diagramText)}</div>
      </body>
      </html>
    `);
    
    // Take screenshot for analysis
    const screenshot = await this.page.screenshot({ fullPage: true });
    
    // For now, return empty array (visual analysis would go here)
    return [];
  }

  escapeHtml(text) {
    const div = '<div>';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  async cleanup() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

// Main function
async function main() {
  const validator = new ReliableAsciiValidator();
  
  try {
    await validator.init();
    
    // Get files to validate
    const files = process.argv.slice(2);
    if (files.length === 0) {
      console.error('Usage: node reliable-validator.js <file1> [file2] ...');
      process.exit(1);
    }
    
    let totalIssues = 0;
    
    for (const file of files) {
      console.log(`\nValidating ${file}...`);
      const issues = await validator.validateFile(file);
      totalIssues += issues.length;
      
      if (issues.length === 0) {
        console.log('  ✅ No issues found');
      } else {
        console.log(`  ❌ Found ${issues.length} issues:`);
        issues.forEach(issue => {
          const location = issue.column 
            ? `${issue.line}:${issue.column}` 
            : `${issue.line}`;
          console.log(`    [${issue.severity}] Line ${location}: ${issue.message}`);
        });
      }
    }
    
    console.log(`\nTotal issues: ${totalIssues}`);
    process.exit(totalIssues > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await validator.cleanup();
  }
}

if (require.main === module) {
  main();
}

module.exports = { ReliableAsciiValidator };