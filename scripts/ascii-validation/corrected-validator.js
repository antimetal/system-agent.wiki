#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');

/**
 * Corrected ASCII Diagram Validator
 * 
 * This validator correctly parses ``` code block pairs.
 * The key insight is that ``` markers toggle the state,
 * and we only collect content when inside a code block.
 */

class CorrectedAsciiValidator {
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
    
    // Find all ``` markers first
    const markers = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === '```' || lines[i].trim().startsWith('```')) {
        markers.push(i);
      }
    }
    
    // Process pairs of markers
    for (let i = 0; i < markers.length - 1; i += 2) {
      const startMarker = markers[i];
      const endMarker = markers[i + 1];
      
      // Extract content between markers
      const blockLines = lines.slice(startMarker + 1, endMarker);
      const text = blockLines.join('\n');
      
      if (this.looksLikeAsciiDiagram(text)) {
        diagrams.push({ 
          text, 
          startLine: startMarker + 1, // Line number where content starts (1-indexed)
          endLine: endMarker 
        });
      }
    }
    return diagrams;
  }

  looksLikeAsciiDiagram(text) {
    // Check for box drawing characters
    return /[┌┐└┘│─├┤┬┴┼]/.test(text);
  }

  validateDiagram(diagramText, startLine) {
    const issues = [];
    const lines = diagramText.split('\n');
    
    // Check if this is a complete box structure
    const firstLine = lines[0] || '';
    const lastLine = lines[lines.length - 1] || '';
    
    if (firstLine.match(/^┌─+┐$/) && lastLine.match(/^└─+┘$/)) {
      // This is a complete outer box - all lines should have same length
      const expectedLength = firstLine.length;
      
      lines.forEach((line, i) => {
        // Skip empty lines
        if (!line.trim()) return;
        
        // Check for length inconsistency
        if (line.length !== expectedLength) {
          const actualLine = startLine + i + 1;
          issues.push({
            line: actualLine,
            type: 'alignment',
            severity: 'error',
            message: `Line length ${line.length} doesn't match box width ${expectedLength}. This causes jagged edges.`
          });
        }
      });
    }
    
    return issues;
  }
}

// Main function
async function main() {
  const validator = new CorrectedAsciiValidator();
  
  try {
    // Get files to validate
    const files = process.argv.slice(2);
    if (files.length === 0) {
      console.error('Usage: node corrected-validator.js <file1> [file2] ...');
      process.exit(1);
    }
    
    let totalIssues = 0;
    
    for (const file of files) {
      console.log('\nValidating', file, '...');
      const issues = await validator.validateFile(file);
      totalIssues += issues.length;
      
      if (issues.length === 0) {
        console.log('  ✅ No issues found');
      } else {
        console.log('  ❌ Found', issues.length, 'issues:');
        issues.forEach(issue => {
          const location = issue.column 
            ? issue.line + ':' + issue.column
            : issue.line.toString();
          console.log('    [' + issue.severity + '] Line', location + ':', issue.message);
        });
      }
    }
    
    console.log('\nTotal issues:', totalIssues);
    process.exit(totalIssues > 0 ? 1 : 0);
    
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { CorrectedAsciiValidator };