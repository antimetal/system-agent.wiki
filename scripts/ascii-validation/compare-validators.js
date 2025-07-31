#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const { AsciiDiagramValidator } = require('./visual-validator');

class ValidationComparator {
  constructor() {
    this.results = {
      static: {},
      visual: {},
      comparison: []
    };
  }

  async runStaticValidation(filePath) {
    // Run the existing check-ascii script on a single file
    try {
      execSync(`node scripts/check-ascii-diagrams.js`, {
        cwd: path.resolve(__dirname, '../..'),
        stdio: 'pipe'
      });
      return { valid: true, issues: [] };
    } catch (error) {
      // Parse error output
      const output = error.stdout?.toString() || '';
      const issues = this.parseStaticValidationOutput(output, filePath);
      return { valid: false, issues };
    }
  }

  parseStaticValidationOutput(output, targetFile) {
    const issues = [];
    const lines = output.split('\n');
    let currentIssue = null;
    
    for (const line of lines) {
      // Match file:line:column pattern
      const fileMatch = line.match(/^(.+):(\d+)(?::(\d+))?$/);
      if (fileMatch && fileMatch[1].includes(targetFile)) {
        currentIssue = {
          file: fileMatch[1],
          line: parseInt(fileMatch[2]),
          column: fileMatch[3] ? parseInt(fileMatch[3]) : null
        };
      } else if (currentIssue && line.includes('Issue:')) {
        currentIssue.issue = line.replace('Issue:', '').trim();
        issues.push(currentIssue);
        currentIssue = null;
      }
    }
    
    return issues;
  }

  async compareValidators() {
    const testFiles = [
      'scripts/ascii-validation/test-cases/valid-diagrams.md',
      'scripts/ascii-validation/test-cases/invalid-diagrams.md',
      'scripts/ascii-validation/test-cases/edge-cases.md'
    ];

    const visualValidator = new AsciiDiagramValidator();
    await visualValidator.init();

    try {
      for (const file of testFiles) {
        console.log(`\nAnalyzing ${file}...`);
        
        // Run static validation
        const staticResult = await this.runStaticValidation(file);
        this.results.static[file] = staticResult;
        
        // Run visual validation
        const visualResults = await visualValidator.validateFile(file);
        this.results.visual[file] = visualResults;
        
        // Compare results
        this.compareFileResults(file, staticResult, visualResults);
      }
      
      // Generate report
      await this.generateReport();
      
    } finally {
      await visualValidator.close();
    }
  }

  compareFileResults(file, staticResult, visualResults) {
    const comparison = {
      file,
      staticValid: staticResult.valid,
      visualValid: visualResults.every(r => r.analysis.valid),
      agreement: null,
      discrepancies: []
    };
    
    // Check agreement
    comparison.agreement = comparison.staticValid === comparison.visualValid;
    
    if (!comparison.agreement) {
      comparison.discrepancies.push({
        type: 'validation_mismatch',
        static: staticResult.valid ? 'valid' : 'invalid',
        visual: comparison.visualValid ? 'valid' : 'invalid',
        details: {
          staticIssues: staticResult.issues,
          visualIssues: visualResults.filter(r => !r.analysis.valid)
        }
      });
    }
    
    this.results.comparison.push(comparison);
  }

  async generateReport() {
    const report = {
      timestamp: new Date().toISOString(),
      summary: {
        totalFiles: this.results.comparison.length,
        agreement: this.results.comparison.filter(c => c.agreement).length,
        discrepancies: this.results.comparison.filter(c => !c.agreement).length
      },
      details: this.results.comparison,
      recommendations: this.generateRecommendations()
    };
    
    await fs.writeFile(
      'scripts/ascii-validation/comparison-report.json',
      JSON.stringify(report, null, 2)
    );
    
    console.log('\n=== Validation Comparison Report ===');
    console.log(`Total files analyzed: ${report.summary.totalFiles}`);
    console.log(`Agreement: ${report.summary.agreement}/${report.summary.totalFiles}`);
    console.log(`Discrepancies: ${report.summary.discrepancies}`);
    
    if (report.summary.discrepancies > 0) {
      console.log('\nDiscrepancy Details:');
      for (const comp of report.details.filter(c => !c.agreement)) {
        console.log(`\n${comp.file}:`);
        console.log(`  Static: ${comp.staticValid ? 'VALID' : 'INVALID'}`);
        console.log(`  Visual: ${comp.visualValid ? 'VALID' : 'INVALID'}`);
      }
    }
    
    console.log('\nFull report saved to: scripts/ascii-validation/comparison-report.json');
  }

  generateRecommendations() {
    const recommendations = [];
    
    // Analyze discrepancies to generate recommendations
    for (const comp of this.results.comparison) {
      if (!comp.agreement) {
        if (comp.staticValid && !comp.visualValid) {
          recommendations.push({
            type: 'false_negative',
            description: 'Static validator passed but visual validation failed',
            file: comp.file,
            action: 'Add visual checks to static validator'
          });
        } else if (!comp.staticValid && comp.visualValid) {
          recommendations.push({
            type: 'false_positive',
            description: 'Static validator failed but visual validation passed',
            file: comp.file,
            action: 'Relax static validation rules for valid patterns'
          });
        }
      }
    }
    
    return recommendations;
  }
}

// Main execution
async function main() {
  const comparator = new ValidationComparator();
  await comparator.compareValidators();
}

if (require.main === module) {
  main().catch(console.error);
}