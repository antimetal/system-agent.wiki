#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');

/**
 * Improved ASCII Diagram Validator
 * 
 * Balances strictness with practicality:
 * - Catches real rendering issues (jagged edges, broken boxes)
 * - Allows valid patterns (tree structures, annotations, nested boxes)
 * - Provides clear, actionable error messages
 */

class ImprovedAsciiValidator {
  constructor() {
    this.issues = [];
  }

  async validateFile(filePath) {
    const content = await fs.readFile(filePath, 'utf8');
    const fileIssues = [];
    
    // Extract and validate each diagram
    const diagrams = this.extractDiagrams(content);
    
    for (const diagram of diagrams) {
      const issues = this.validateDiagram(diagram.text, diagram.startLine);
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
    // Check for box drawing characters
    return /[┌┐└┘│─├┤┬┴┼╔╗╚╝║═╠╣╦╩╬+\-|]/.test(text);
  }

  validateDiagram(diagramText, startLine) {
    const issues = [];
    const lines = diagramText.split('\n');
    
    // Analyze diagram structure
    const analysis = this.analyzeDiagramStructure(lines);
    
    // Only check line consistency for box diagrams
    if (analysis.isBoxDiagram) {
      issues.push(...this.checkBoxDiagramConsistency(lines, startLine, analysis));
    }
    
    // Check for broken structures
    issues.push(...this.checkBrokenStructures(lines, startLine));
    
    // Check character encoding
    issues.push(...this.checkCharacterEncoding(lines, startLine));
    
    // Check corner connections
    issues.push(...this.checkCornerConnections(lines, startLine));
    
    return issues;
  }

  analyzeDiagramStructure(lines) {
    const analysis = {
      isBoxDiagram: false,
      hasOuterBox: false,
      hasNestedBoxes: false,
      isTreeStructure: false,
      isFlowDiagram: false,
      outerBoxBounds: null
    };
    
    // Check for outer box pattern
    const firstLine = lines[0] || '';
    const lastLine = lines[lines.length - 1] || '';
    
    if (firstLine.match(/^┌─+┐$/) && lastLine.match(/^└─+┘$/)) {
      analysis.hasOuterBox = true;
      analysis.isBoxDiagram = true;
      
      // Find the bounds of the outer box
      let rightEdgeCol = firstLine.length - 1;
      analysis.outerBoxBounds = {
        top: 0,
        bottom: lines.length - 1,
        left: 0,
        right: rightEdgeCol
      };
    }
    
    // Check for tree structure patterns
    if (lines.some(line => line.includes('├─') || line.includes('└─'))) {
      analysis.isTreeStructure = true;
    }
    
    // Check for flow diagram patterns
    if (lines.some(line => line.includes('─▶') || line.includes('◄─'))) {
      analysis.isFlowDiagram = true;
    }
    
    // Check for nested boxes
    if (lines.some(line => line.match(/│.*│.*│/))) {
      analysis.hasNestedBoxes = true;
    }
    
    return analysis;
  }

  checkBoxDiagramConsistency(lines, startLine, analysis) {
    const issues = [];
    
    if (!analysis.hasOuterBox) return issues;
    
    const bounds = analysis.outerBoxBounds;
    const expectedLength = bounds.right + 1;
    
    // Check each line within the outer box
    for (let i = bounds.top; i <= bounds.bottom; i++) {
      const line = lines[i];
      
      // Skip empty lines
      if (!line.trim()) continue;
      
      // Check line length
      if (line.length !== expectedLength) {
        issues.push({
          line: startLine + i + 1,
          type: 'alignment',
          severity: 'error',
          message: `Line length ${line.length} doesn't match box width ${expectedLength}. This causes jagged edges.`
        });
      }
      
      // Check that box edges have vertical bars in correct positions
      if (i > bounds.top && i < bounds.bottom) {
        // Should have │ at start and end
        if (line[bounds.left] !== '│') {
          issues.push({
            line: startLine + i + 1,
            column: bounds.left + 1,
            type: 'structure',
            severity: 'error',
            message: 'Missing left edge vertical bar'
          });
        }
        
        if (line[bounds.right] !== '│') {
          issues.push({
            line: startLine + i + 1,
            column: bounds.right + 1,
            type: 'structure',
            severity: 'error',
            message: 'Missing right edge vertical bar'
          });
        }
      }
    }
    
    return issues;
  }

  checkBrokenStructures(lines, startLine) {
    const issues = [];
    
    lines.forEach((line, i) => {
      // Check for incomplete box tops/bottoms
      if (line.match(/^┌[─┬]*$/) || line.match(/^[─┴]*┘$/)) {
        issues.push({
          line: startLine + i + 1,
          type: 'structure',
          severity: 'error',
          message: 'Incomplete box - missing edge'
        });
      }
      
      // Check for orphaned arrows
      if (line.match(/^\s*[▲▼◄►]\s*$/)) {
        const hasConnection = 
          (i > 0 && /[│├└]/.test(lines[i - 1])) ||
          (i < lines.length - 1 && /[│├┌]/.test(lines[i + 1]));
        
        if (!hasConnection) {
          issues.push({
            line: startLine + i + 1,
            type: 'structure',
            severity: 'warning',
            message: 'Orphaned arrow - not connected to any structure'
          });
        }
      }
    });
    
    return issues;
  }

  checkCharacterEncoding(lines, startLine) {
    const issues = [];
    
    lines.forEach((line, i) => {
      // Check for truly mixed character sets in the same structure
      const segments = this.segmentLine(line);
      
      segments.forEach(segment => {
        if (segment.isMixed) {
          issues.push({
            line: startLine + i + 1,
            type: 'encoding',
            severity: 'error',
            message: 'Mixed ASCII and Unicode box drawing in same structure'
          });
        }
      });
      
      // Check for broken Unicode
      if (line.match(/[┌┐└┘][^─│┬┴┼\s]/) || line.match(/[^─│├┤┼\s][┌┐└┘]/)) {
        issues.push({
          line: startLine + i + 1,
          type: 'encoding',
          severity: 'error',
          message: 'Broken box drawing - corners not properly connected'
        });
      }
    });
    
    return issues;
  }

  checkCornerConnections(lines, startLine) {
    const issues = [];
    const grid = lines.map(line => line.split(''));
    
    lines.forEach((line, row) => {
      // Find all corners
      const corners = [
        { char: '┌', needsRight: true, needsBelow: true },
        { char: '┐', needsLeft: true, needsBelow: true },
        { char: '└', needsRight: true, needsAbove: true },
        { char: '┘', needsLeft: true, needsAbove: true }
      ];
      
      for (const corner of corners) {
        let col = -1;
        while ((col = line.indexOf(corner.char, col + 1)) !== -1) {
          let isValid = true;
          
          // Check connections
          if (corner.needsRight && col < line.length - 1) {
            const right = line[col + 1];
            // Allow tree branches: └──┐ is valid
            const isTreeBranch = corner.char === '└' && 
                                line.substring(col).match(/^└─+┐/);
            
            if (!['─', '┬', '┴', '┼'].includes(right) && 
                !isTreeBranch && right !== ' ') {
              isValid = false;
            }
          }
          
          if (corner.needsLeft && col > 0) {
            const left = line[col - 1];
            if (!['─', '┬', '┴', '┼'].includes(left) && left !== ' ') {
              isValid = false;
            }
          }
          
          if (corner.needsAbove && row > 0) {
            const above = grid[row - 1][col] || ' ';
            if (!['│', '├', '┤', '┼'].includes(above) && above !== ' ') {
              isValid = false;
            }
          }
          
          if (corner.needsBelow && row < grid.length - 1) {
            const below = grid[row + 1][col] || ' ';
            if (!['│', '├', '┤', '┼'].includes(below) && below !== ' ') {
              isValid = false;
            }
          }
          
          if (!isValid) {
            issues.push({
              line: startLine + row + 1,
              column: col + 1,
              type: 'structure',
              severity: 'error',
              message: `Corner ${corner.char} not properly connected`
            });
          }
        }
      }
    });
    
    return issues;
  }

  segmentLine(line) {
    // Split line into segments of consistent character type
    const segments = [];
    let currentSegment = { text: '', type: null, isMixed: false };
    
    for (const char of line) {
      const charType = this.getCharType(char);
      
      if (currentSegment.type === null) {
        currentSegment.type = charType;
        currentSegment.text = char;
      } else if (currentSegment.type === charType || charType === 'other') {
        currentSegment.text += char;
      } else {
        // Check if mixing ASCII and Unicode box chars
        if ((currentSegment.type === 'ascii' && charType === 'unicode') ||
            (currentSegment.type === 'unicode' && charType === 'ascii')) {
          currentSegment.isMixed = true;
        }
        segments.push(currentSegment);
        currentSegment = { text: char, type: charType, isMixed: false };
      }
    }
    
    if (currentSegment.text) {
      segments.push(currentSegment);
    }
    
    return segments;
  }

  getCharType(char) {
    if (/[+\-|]/.test(char)) return 'ascii';
    if (/[┌┐└┘│─├┤┬┴┼╔╗╚╝║═╠╣╦╩╬]/.test(char)) return 'unicode';
    return 'other';
  }
}

// Main function
async function main() {
  const validator = new ImprovedAsciiValidator();
  
  try {
    // Get files to validate
    const files = process.argv.slice(2);
    if (files.length === 0) {
      console.error('Usage: node improved-validator.js <file1> [file2] ...');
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
  }
}

if (require.main === module) {
  main();
}

module.exports = { ImprovedAsciiValidator };