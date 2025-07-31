#!/usr/bin/env node

const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');
const marked = require('marked');

// Configure marked to preserve ASCII diagrams
marked.setOptions({
  breaks: true,
  gfm: true,
});

class AsciiDiagramValidator {
  constructor() {
    this.browser = null;
    this.page = null;
  }

  async init() {
    this.browser = await chromium.launch({ headless: true });
    this.page = await this.browser.newPage();
    
    // Set up a simple HTML template for rendering
    await this.page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body {
            font-family: monospace;
            font-size: 14px;
            line-height: 1.4;
            padding: 20px;
            background: white;
          }
          pre {
            background: #f6f8fa;
            padding: 16px;
            overflow: auto;
            border-radius: 6px;
            line-height: 1.45;
          }
          code {
            font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
            font-size: 14px;
          }
          .diagram-container {
            margin: 20px 0;
            border: 1px solid #e1e4e8;
            padding: 10px;
            background: #f6f8fa;
          }
        </style>
      </head>
      <body>
        <div id="content"></div>
      </body>
      </html>
    `);
  }

  async validateDiagram(diagramText, testName) {
    // Wrap diagram in markdown code block
    const markdown = '```\n' + diagramText + '\n```';
    const html = marked.parse(markdown);
    
    // Update page content
    await this.page.evaluate((html) => {
      document.getElementById('content').innerHTML = `
        <h3>${testName}</h3>
        <div class="diagram-container">${html}</div>
      `;
    }, html);
    
    // Take screenshot
    const screenshot = await this.page.screenshot({
      clip: await this.page.evaluate(() => {
        const element = document.querySelector('.diagram-container');
        const rect = element.getBoundingClientRect();
        return {
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height
        };
      })
    });
    
    // Analyze for visual issues
    const analysis = await this.analyzeDiagramVisually(screenshot);
    
    return {
      testName,
      screenshot,
      analysis
    };
  }

  async analyzeDiagramVisually(screenshot) {
    // This is where we would implement visual analysis
    // For now, we'll create the structure for future implementation
    const issues = [];
    
    // Future implementation ideas:
    // 1. Check for broken box lines using edge detection
    // 2. Verify character alignment using OCR
    // 3. Detect floating or disconnected elements
    // 4. Check for consistent spacing
    
    return {
      valid: issues.length === 0,
      issues
    };
  }

  async validateFile(filePath) {
    const content = await fs.readFile(filePath, 'utf8');
    const codeBlocks = this.extractCodeBlocks(content);
    const results = [];
    
    for (const [index, block] of codeBlocks.entries()) {
      const testName = `${path.basename(filePath)} - Block ${index + 1}`;
      const result = await this.validateDiagram(block, testName);
      results.push(result);
      
      // Save screenshot
      const screenshotPath = path.join(
        'scripts/ascii-validation/screenshots',
        `${path.basename(filePath, '.md')}-block-${index + 1}.png`
      );
      await fs.mkdir(path.dirname(screenshotPath), { recursive: true });
      await fs.writeFile(screenshotPath, result.screenshot);
    }
    
    return results;
  }

  extractCodeBlocks(markdown) {
    const codeBlocks = [];
    const lines = markdown.split('\n');
    let inCodeBlock = false;
    let currentBlock = [];
    
    for (const line of lines) {
      if (line.trim() === '```') {
        if (inCodeBlock) {
          // End of code block
          const blockContent = currentBlock.join('\n');
          // Only include blocks that look like ASCII diagrams
          if (this.looksLikeAsciiDiagram(blockContent)) {
            codeBlocks.push(blockContent);
          }
          currentBlock = [];
          inCodeBlock = false;
        } else {
          // Start of code block
          inCodeBlock = true;
        }
      } else if (inCodeBlock) {
        currentBlock.push(line);
      }
    }
    
    return codeBlocks;
  }

  looksLikeAsciiDiagram(text) {
    // Check if text contains box drawing characters
    const boxChars = ['┌', '┐', '└', '┘', '│', '─', '├', '┤', '┬', '┴', '┼', '▲', '▼', '◄', '►'];
    return boxChars.some(char => text.includes(char));
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

// Main execution
async function main() {
  const validator = new AsciiDiagramValidator();
  await validator.init();
  
  try {
    // Validate test cases
    const testFiles = [
      'scripts/ascii-validation/test-cases/valid-diagrams.md',
      'scripts/ascii-validation/test-cases/invalid-diagrams.md',
      'scripts/ascii-validation/test-cases/edge-cases.md'
    ];
    
    for (const file of testFiles) {
      console.log(`\nValidating ${file}...`);
      const results = await validator.validateFile(file);
      
      console.log(`Found ${results.length} diagrams`);
      for (const result of results) {
        console.log(`  - ${result.testName}: ${result.analysis.valid ? '✓' : '✗'}`);
        if (!result.analysis.valid) {
          console.log(`    Issues: ${result.analysis.issues.join(', ')}`);
        }
      }
    }
    
    // Generate comparison report
    await generateComparisonReport();
    
  } finally {
    await validator.close();
  }
}

async function generateComparisonReport() {
  const report = {
    timestamp: new Date().toISOString(),
    testCases: [],
    summary: {
      total: 0,
      visuallyValid: 0,
      staticValid: 0,
      agreement: 0
    }
  };
  
  // This will be populated after running both validators
  await fs.writeFile(
    'scripts/ascii-validation/validation-report.json',
    JSON.stringify(report, null, 2)
  );
}

// Run if called directly
if (require.main === module) {
  main().catch(console.error);
}

module.exports = { AsciiDiagramValidator };