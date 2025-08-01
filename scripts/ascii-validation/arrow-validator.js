#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');

/**
 * ASCII Arrow Validator
 * 
 * This validator checks for Unicode arrows in ASCII diagrams and ensures
 * only simple ASCII arrows are used:
 * - Horizontal: --> (right), <-- (left)
 * - Vertical: v (down), ^ (up), | (connection)
 */

class ArrowValidator {
  constructor() {
    this.issues = [];
    // Unicode arrows that should not be used
    this.forbiddenArrows = {
      '▲': '^',
      '▼': 'v',
      '◄': '<--',
      '►': '-->',
      '→': '-->',
      '←': '<--',
      '↑': '^',
      '↓': 'v',
      '▶': '-->',
      '◀': '<--'
    };
  }

  async validateFile(filePath) {
    const content = await fs.readFile(filePath, 'utf8');
    const fileIssues = [];
    
    // Check entire file for forbidden arrows
    const lines = content.split('\n');
    
    lines.forEach((line, index) => {
      // Skip lines that are part of inline code showing what NOT to use
      if (line.includes('Never use Unicode arrows') && line.includes('(') && line.includes(')')) {
        return; // Skip this line as it's documenting what not to use
      }
      
      // Check each forbidden arrow
      for (const [unicode, replacement] of Object.entries(this.forbiddenArrows)) {
        const positions = this.findAllOccurrences(line, unicode);
        
        positions.forEach(column => {
          // Skip if the arrow is inside backticks (inline code)
          if (this.isInInlineCode(line, column)) {
            return;
          }
          
          fileIssues.push({
            file: filePath,
            line: index + 1,
            column: column + 1,
            type: 'unicode-arrow',
            severity: 'error',
            message: `Unicode arrow '${unicode}' found. Use '${replacement}' instead.`,
            unicode,
            replacement
          });
        });
      }
    });
    
    return fileIssues;
  }

  findAllOccurrences(str, substr) {
    const positions = [];
    let pos = str.indexOf(substr);
    
    while (pos !== -1) {
      positions.push(pos);
      pos = str.indexOf(substr, pos + 1);
    }
    
    return positions;
  }

  isInInlineCode(line, position) {
    // Count backticks before the position
    let backtickCount = 0;
    for (let i = 0; i < position; i++) {
      if (line[i] === '`') {
        backtickCount++;
      }
    }
    // If odd number of backticks, we're inside inline code
    return backtickCount % 2 === 1;
  }

  // Check if the issue is within a code block (to avoid false positives in explanatory text)
  isInCodeBlock(content, lineIndex) {
    const lines = content.split('\n');
    let inCodeBlock = false;
    
    for (let i = 0; i < lineIndex; i++) {
      if (lines[i].trim() === '```' || lines[i].trim().startsWith('```')) {
        inCodeBlock = !inCodeBlock;
      }
    }
    
    return inCodeBlock;
  }
}

// Main function
async function main() {
  const validator = new ArrowValidator();
  
  try {
    // Get files to validate
    const files = process.argv.slice(2);
    if (files.length === 0) {
      console.error('Usage: node arrow-validator.js <file1> [file2] ...');
      console.error('\nThis validator checks for Unicode arrows and suggests ASCII replacements.');
      console.error('\nAllowed arrows:');
      console.error('  Horizontal: --> (right), <-- (left)');
      console.error('  Vertical: v (down), ^ (up), | (connection)');
      process.exit(1);
    }
    
    let totalIssues = 0;
    
    for (const file of files) {
      console.log('\nChecking arrows in', file, '...');
      const issues = await validator.validateFile(file);
      totalIssues += issues.length;
      
      if (issues.length === 0) {
        console.log('  ✅ No Unicode arrows found');
      } else {
        console.log(`  ❌ Found ${issues.length} Unicode arrow(s):`);
        issues.forEach(issue => {
          console.log(`    Line ${issue.line}:${issue.column}: '${issue.unicode}' → '${issue.replacement}'`);
        });
      }
    }
    
    console.log('\nTotal Unicode arrows found:', totalIssues);
    
    if (totalIssues > 0) {
      console.log('\nTo fix these issues, replace Unicode arrows with ASCII equivalents:');
      console.log('  - Horizontal arrows: use --> or <--');
      console.log('  - Vertical arrows: use v or ^');
      console.log('  - Connections: use standard | and - characters');
    }
    
    process.exit(totalIssues > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { ArrowValidator };