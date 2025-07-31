#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const glob = require('glob');

// Common ASCII diagram issues
const issues = [];

// Box drawing characters that should be used
const validBoxChars = {
  horizontal: '─',
  vertical: '│',
  topLeft: '┌',
  topRight: '┐',
  bottomLeft: '└',
  bottomRight: '┘',
  cross: '┼',
  teeDown: '┬',
  teeUp: '┴',
  teeRight: '├',
  teeLeft: '┤'
};

// Common incorrect characters
const invalidChars = {
  '-': '─',  // ASCII dash instead of box drawing
  '|': '│',  // ASCII pipe instead of box drawing
  '+': '┼ or corner',  // ASCII plus instead of box drawing
};

function checkFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  let inCodeBlock = false;
  let codeBlockStart = 0;
  
  lines.forEach((line, index) => {
    const lineNum = index + 1;
    
    // Track code blocks
    if (line.trim() === '```') {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeBlockStart = lineNum;
      } else {
        inCodeBlock = false;
      }
      return;
    }
    
    // Skip if not in a code block
    if (!inCodeBlock) return;
    
    // Check for box drawing issues
    if (line.includes('┌') || line.includes('│') || line.includes('└') || 
        line.includes('┐') || line.includes('┘') || line.includes('├') ||
        line.includes('┤') || line.includes('┬') || line.includes('┴')) {
      
      // This appears to be an ASCII diagram
      
      // Check for mixed ASCII and Unicode
      if (line.includes('-') && (line.includes('─') || line.includes('│'))) {
        issues.push({
          file: filePath,
          line: lineNum,
          issue: 'Mixed ASCII dash (-) and Unicode box drawing',
          text: line
        });
      }
      
      if (line.includes('|') && (line.includes('│') || line.includes('─'))) {
        issues.push({
          file: filePath,
          line: lineNum,
          issue: 'Mixed ASCII pipe (|) and Unicode box drawing',
          text: line
        });
      }
      
      // Check for malformed corners and connections
      const chars = line.split('');
      chars.forEach((char, i) => {
        const prev = chars[i - 1] || ' ';
        const next = chars[i + 1] || ' ';
        
        // Check corner alignment
        if (char === '┌' && next !== '─') {
          if (next !== ' ' && next !== '\t') {
            issues.push({
              file: filePath,
              line: lineNum,
              issue: `Top-left corner ┌ not followed by ─ (found '${next}')`,
              text: line,
              column: i + 1
            });
          }
        }
        
        if (char === '┐' && prev !== '─') {
          if (prev !== ' ' && prev !== '\t') {
            issues.push({
              file: filePath,
              line: lineNum,
              issue: `Top-right corner ┐ not preceded by ─ (found '${prev}')`,
              text: line,
              column: i + 1
            });
          }
        }
        
        // Check for broken box characters
        if (char === '-' && (prev === '─' || next === '─')) {
          issues.push({
            file: filePath,
            line: lineNum,
            issue: 'ASCII dash (-) breaking Unicode box line',
            text: line,
            column: i + 1
          });
        }
      });
      
      // Check vertical alignment
      if (lineNum > codeBlockStart + 1 && lines[index - 1]) {
        const prevLine = lines[index - 1];
        
        // Find vertical bars and check alignment
        for (let i = 0; i < line.length; i++) {
          if (line[i] === '│') {
            // Check if there's a connecting character above
            if (prevLine[i] && prevLine[i] !== '│' && prevLine[i] !== '┌' && 
                prevLine[i] !== '┐' && prevLine[i] !== '┬' && prevLine[i] !== '┼' &&
                prevLine[i] !== '├' && prevLine[i] !== '┤' && prevLine[i] !== ' ') {
              issues.push({
                file: filePath,
                line: lineNum,
                issue: `Vertical bar │ not aligned with box drawing above (found '${prevLine[i]}')`,
                text: line,
                column: i + 1
              });
            }
          }
        }
      }
    }
    
    // Check for pure ASCII diagrams that should use Unicode
    if (line.includes('+--') || line.includes('--+') || line.includes('+-') || 
        line.includes('-+') || line.match(/\+[\s\-]+\+/)) {
      issues.push({
        file: filePath,
        line: lineNum,
        issue: 'ASCII-style diagram detected (+, -, |) - should use Unicode box drawing',
        text: line
      });
    }
  });
}

// Find all markdown files
const files = glob.sync('**/*.md', { 
  ignore: ['node_modules/**', '.git/**'] 
});

console.log(`Checking ${files.length} markdown files for ASCII diagram issues...\n`);

files.forEach(file => {
  checkFile(file);
});

if (issues.length === 0) {
  console.log('✅ No ASCII diagram issues found!');
  process.exit(0);
} else {
  console.log(`❌ Found ${issues.length} ASCII diagram issues:\n`);
  
  issues.forEach(issue => {
    console.log(`${issue.file}:${issue.line}${issue.column ? ':' + issue.column : ''}`);
    console.log(`  Issue: ${issue.issue}`);
    console.log(`  Line: ${issue.text.trim()}`);
    console.log();
  });
  
  process.exit(1);
}