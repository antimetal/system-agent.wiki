#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');

/**
 * Strict ASCII Diagram Validator
 * 
 * Enforces proper ASCII diagram rendering with:
 * - Consistent line lengths for aligned edges
 * - Proper corner connections
 * - Unbroken vertical lines
 * - No mixed character sets
 */

class StrictAsciiValidator {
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
    // Check for box drawing characters or ASCII art
    return /[┌┐└┘│─├┤┬┴┼+\-|]/.test(text) && 
           (text.includes('┌') || text.includes('+--') || text.includes('│'));
  }

  validateDiagram(diagramText, startLine) {
    const issues = [];
    const lines = diagramText.split('\n').filter(line => line.trim().length > 0);
    
    if (lines.length === 0) return issues;
    
    // 1. Check line length consistency (critical for alignment)
    issues.push(...this.checkLineLengthConsistency(lines, startLine));
    
    // 2. Check right edge alignment
    issues.push(...this.checkRightEdgeAlignment(lines, startLine));
    
    // 3. Check box structural integrity
    issues.push(...this.checkBoxStructure(lines, startLine));
    
    // 4. Check character encoding consistency
    issues.push(...this.checkCharacterEncoding(lines, startLine));
    
    // 5. Check corner connections
    issues.push(...this.checkCornerConnections(lines, startLine));
    
    return issues;
  }

  checkLineLengthConsistency(lines, startLine) {
    const issues = [];
    
    // Detect if this looks like a box diagram
    const hasBox = lines.some(line => 
      line.includes('┌') && line.includes('┐') ||
      line.includes('└') && line.includes('┘')
    );
    
    if (!hasBox) return issues;
    
    // Find the expected line length (most common length)
    const lengths = lines.map(line => line.length);
    const lengthCounts = {};
    lengths.forEach(len => {
      lengthCounts[len] = (lengthCounts[len] || 0) + 1;
    });
    
    // Get the most common length
    let expectedLength = 0;
    let maxCount = 0;
    for (const [len, count] of Object.entries(lengthCounts)) {
      if (count > maxCount) {
        maxCount = count;
        expectedLength = parseInt(len);
      }
    }
    
    // Check for lines that deviate from expected length
    lines.forEach((line, i) => {
      // Skip lines that are clearly annotations or labels outside boxes
      if (this.isAnnotationLine(line, lines, i)) return;
      
      const diff = Math.abs(line.length - expectedLength);
      if (diff > 0 && this.looksLikeBoxEdge(line)) {
        issues.push({
          line: startLine + i + 1,
          type: 'alignment',
          severity: 'error',
          message: `Line length inconsistency: ${line.length} chars (expected ${expectedLength}). This causes misaligned edges.`
        });
      }
    });
    
    return issues;
  }

  checkRightEdgeAlignment(lines, startLine) {
    const issues = [];
    
    // Find vertical bars that should form right edges
    const rightEdgePositions = new Map();
    
    lines.forEach((line, i) => {
      // Find rightmost │ in each line
      const lastBarIndex = line.lastIndexOf('│');
      if (lastBarIndex !== -1) {
        const count = rightEdgePositions.get(lastBarIndex) || 0;
        rightEdgePositions.set(lastBarIndex, count + 1);
      }
    });
    
    // Find the most common right edge position
    let expectedRightEdge = -1;
    let maxCount = 0;
    for (const [pos, count] of rightEdgePositions.entries()) {
      if (count > maxCount) {
        maxCount = count;
        expectedRightEdge = pos;
      }
    }
    
    // Check for misaligned right edges
    if (expectedRightEdge !== -1 && maxCount > 2) {
      lines.forEach((line, i) => {
        const lastBarIndex = line.lastIndexOf('│');
        if (lastBarIndex !== -1 && lastBarIndex !== expectedRightEdge) {
          // Check if this is part of a nested box (which is ok)
          if (!this.isNestedBox(line, lines, i)) {
            issues.push({
              line: startLine + i + 1,
              column: lastBarIndex + 1,
              type: 'alignment',
              severity: 'error',
              message: `Right edge misalignment: vertical bar at column ${lastBarIndex + 1} (expected ${expectedRightEdge + 1})`
            });
          }
        }
      });
    }
    
    return issues;
  }

  checkBoxStructure(lines, startLine) {
    const issues = [];
    
    // Check for incomplete boxes
    lines.forEach((line, i) => {
      // Check for box top/bottom that doesn't close
      if (line.match(/^┌[─┬]*$/) || line.match(/^[─┬]*┐$/)) {
        issues.push({
          line: startLine + i + 1,
          type: 'structure',
          severity: 'error',
          message: 'Incomplete box - missing edge'
        });
      }
      
      // Check for floating vertical bars (not connected)
      const verticalBars = [...line.matchAll(/│/g)];
      for (const match of verticalBars) {
        const col = match.index;
        const above = i > 0 ? lines[i - 1][col] : ' ';
        const below = i < lines.length - 1 ? lines[i + 1][col] : ' ';
        
        // Check if truly floating (not part of box structure or annotation)
        if (this.isFloatingVerticalBar(line, lines, i, col, above, below)) {
          issues.push({
            line: startLine + i + 1,
            column: col + 1,
            type: 'structure',
            severity: 'error',
            message: 'Floating vertical bar - not properly connected'
          });
        }
      }
    });
    
    return issues;
  }

  checkCharacterEncoding(lines, startLine) {
    const issues = [];
    
    lines.forEach((line, i) => {
      // Check for mixed ASCII and Unicode in box drawing
      if (this.hasMixedBoxDrawing(line)) {
        issues.push({
          line: startLine + i + 1,
          type: 'encoding',
          severity: 'error',
          message: 'Mixed ASCII and Unicode box drawing characters in same structure'
        });
      }
    });
    
    return issues;
  }

  checkCornerConnections(lines, startLine) {
    const issues = [];
    const grid = lines.map(line => line.split(''));
    
    lines.forEach((line, row) => {
      // Check each corner character
      const corners = [
        { char: '┌', right: '─┬', below: '│├' },
        { char: '┐', left: '─┬', below: '│┤' },
        { char: '└', right: '─┴', above: '│├' },
        { char: '┘', left: '─┴', above: '│┤' }
      ];
      
      for (const corner of corners) {
        let col = -1;
        while ((col = line.indexOf(corner.char, col + 1)) !== -1) {
          let isValid = true;
          let reason = '';
          
          // Check horizontal connection
          if (corner.right) {
            const rightChar = col < line.length - 1 ? line[col + 1] : ' ';
            if (!corner.right.includes(rightChar) && rightChar !== ' ') {
              // Special case: tree branches like └───┐ are valid
              if (!(corner.char === '└' && this.isTreeBranch(line, col))) {
                isValid = false;
                reason = `${corner.char} not properly connected to the right`;
              }
            }
          }
          
          if (corner.left) {
            const leftChar = col > 0 ? line[col - 1] : ' ';
            if (!corner.left.includes(leftChar) && leftChar !== ' ') {
              isValid = false;
              reason = `${corner.char} not properly connected to the left`;
            }
          }
          
          // Check vertical connection
          if (corner.above && row > 0) {
            const aboveChar = grid[row - 1][col] || ' ';
            if (!corner.above.includes(aboveChar) && aboveChar !== ' ') {
              isValid = false;
              reason = `${corner.char} not properly connected above`;
            }
          }
          
          if (corner.below && row < grid.length - 1) {
            const belowChar = grid[row + 1][col] || ' ';
            if (!corner.below.includes(belowChar) && belowChar !== ' ') {
              isValid = false;
              reason = `${corner.char} not properly connected below`;
            }
          }
          
          if (!isValid) {
            issues.push({
              line: startLine + row + 1,
              column: col + 1,
              type: 'structure',
              severity: 'error',
              message: `Invalid corner connection: ${reason}`
            });
          }
        }
      }
    });
    
    return issues;
  }

  // Helper methods
  
  isAnnotationLine(line, lines, index) {
    // Lines with arrows and text are often annotations
    return /[←→↑↓◄►]\s*\w+/.test(line) ||
           // Lines that are clearly labels
           /^\s*(Request|Response|Metrics|Logs|HTTP|Port|API)/i.test(line);
  }
  
  looksLikeBoxEdge(line) {
    // Line contains box drawing characters that form edges
    return /[┌┐└┘│]/.test(line);
  }
  
  isNestedBox(line, lines, index) {
    // Check if this line is part of a nested box structure
    // by looking for double vertical bars pattern
    return /│.*│.*│/.test(line);
  }
  
  isFloatingVerticalBar(line, lines, rowIndex, colIndex, above, below) {
    // Skip if it's connecting to box elements
    const validConnections = ['│', '┌', '┐', '└', '┘', '├', '┤', '┬', '┴', '┼', '─'];
    if (validConnections.includes(above) || validConnections.includes(below)) {
      return false;
    }
    
    // Skip if it's part of an annotation
    const afterBar = line.substring(colIndex + 1);
    if (/^\s*[←→↑↓◄►]/.test(afterBar)) {
      return false;
    }
    
    // Skip if it's clearly a divider or continuation
    if (rowIndex > 0 && rowIndex < lines.length - 1) {
      const prevLine = lines[rowIndex - 1];
      const nextLine = lines[rowIndex + 1];
      // Allow gaps in tree structures
      if (prevLine.includes('├') || prevLine.includes('└') || 
          nextLine.includes('├') || nextLine.includes('└')) {
        return false;
      }
    }
    
    return true;
  }
  
  hasMixedBoxDrawing(line) {
    // Look for ASCII box chars mixed with Unicode box chars
    const asciiBox = /[+\-|]/.test(line);
    const unicodeBox = /[┌┐└┘│─├┤┬┴┼]/.test(line);
    
    if (asciiBox && unicodeBox) {
      // Check if they're actually mixed in the same structure
      // (not just on the same line for different purposes)
      return /[+\-|][┌┐└┘│─├┤┬┴┼]|[┌┐└┘│─├┤┬┴┼][+\-|]/.test(line);
    }
    
    return false;
  }
  
  isTreeBranch(line, position) {
    // Check if this is a tree branch pattern like └───┐
    const after = line.substring(position);
    return /^└─+┐/.test(after) || /^└─+\s*┌/.test(after);
  }
}

// Main function
async function main() {
  const validator = new StrictAsciiValidator();
  
  try {
    // Get files to validate
    const files = process.argv.slice(2);
    if (files.length === 0) {
      console.error('Usage: node strict-validator.js <file1> [file2] ...');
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

module.exports = { StrictAsciiValidator };