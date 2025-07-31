#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

// Test both validators and compare results
async function testValidators() {
  console.log('Testing ASCII Diagram Validators\n');
  console.log('='.repeat(50) + '\n');
  
  const testFiles = [
    'scripts/ascii-validation/test-cases/valid-diagrams.md',
    'scripts/ascii-validation/test-cases/invalid-diagrams.md',
    'scripts/ascii-validation/test-cases/edge-cases.md'
  ];
  
  const results = {
    original: {},
    enhanced: {},
    comparison: {}
  };
  
  // Test original validator
  console.log('Running original validator...');
  try {
    execSync('node scripts/check-ascii-diagrams.js', { encoding: 'utf8' });
    results.original.status = 'passed';
    results.original.issues = 0;
  } catch (error) {
    results.original.status = 'failed';
    const output = error.stdout || error.message;
    const match = output.match(/Found (\d+) ASCII diagram issues/);
    results.original.issues = match ? parseInt(match[1]) : 'unknown';
    results.original.output = output;
  }
  
  // Test enhanced validator
  console.log('\nRunning enhanced validator...');
  try {
    const output = execSync(`node scripts/ascii-validation/enhanced-validator.js ${testFiles.join(' ')}`, { encoding: 'utf8' });
    results.enhanced.status = 'passed';
    results.enhanced.output = output;
    
    // Parse summary from output
    const validMatch = output.match(/Valid: (\d+)/);
    const invalidMatch = output.match(/Invalid: (\d+)/);
    results.enhanced.valid = validMatch ? parseInt(validMatch[1]) : 0;
    results.enhanced.invalid = invalidMatch ? parseInt(invalidMatch[1]) : 0;
  } catch (error) {
    results.enhanced.status = 'failed';
    const output = error.stdout || error.message;
    results.enhanced.output = output;
    
    const invalidMatch = output.match(/Invalid: (\d+)/);
    results.enhanced.invalid = invalidMatch ? parseInt(invalidMatch[1]) : 'unknown';
  }
  
  // Load validation report if it exists
  try {
    const reportPath = 'scripts/ascii-validation/validation-report.json';
    const report = JSON.parse(await fs.readFile(reportPath, 'utf8'));
    results.enhanced.report = report;
  } catch (error) {
    // Report might not exist
  }
  
  // Compare results
  console.log('\n' + '='.repeat(50));
  console.log('Comparison Results:\n');
  
  console.log('Original Validator:');
  console.log(`  Status: ${results.original.status}`);
  console.log(`  Issues found: ${results.original.issues}`);
  
  console.log('\nEnhanced Validator:');
  console.log(`  Status: ${results.enhanced.status}`);
  console.log(`  Valid diagrams: ${results.enhanced.valid || 'N/A'}`);
  console.log(`  Invalid diagrams: ${results.enhanced.invalid || 'N/A'}`);
  
  // Analyze specific test cases
  console.log('\n' + '='.repeat(50));
  console.log('Test Case Analysis:\n');
  
  for (const testFile of testFiles) {
    const fileName = path.basename(testFile);
    console.log(`${fileName}:`);
    
    // Expected results based on file name
    const shouldBeValid = fileName.includes('valid');
    const isEdgeCase = fileName.includes('edge');
    
    if (isEdgeCase) {
      console.log('  Expected: Mixed results (edge cases)');
    } else {
      console.log(`  Expected: ${shouldBeValid ? 'All valid' : 'All invalid'}`);
    }
    
    // Check if enhanced validator agrees with expected results
    if (results.enhanced.report) {
      const fileResult = results.enhanced.report.files.find(f => f.file === testFile);
      if (fileResult) {
        const validCount = fileResult.diagrams.filter(d => d.overall.valid).length;
        const invalidCount = fileResult.diagrams.filter(d => !d.overall.valid).length;
        
        console.log(`  Enhanced validator: ${validCount} valid, ${invalidCount} invalid`);
        
        if (!isEdgeCase) {
          const correct = shouldBeValid ? invalidCount === 0 : validCount === 0;
          console.log(`  Result: ${correct ? '✅ Correct' : '❌ Incorrect'}`);
        }
      }
    }
    
    console.log('');
  }
  
  // Generate comparison report
  const comparisonReport = {
    timestamp: new Date().toISOString(),
    validators: {
      original: results.original,
      enhanced: results.enhanced
    },
    analysis: {
      originalOverlyStrict: results.original.issues > 20,
      enhancedMoreAccurate: results.enhanced.status === 'passed' || results.enhanced.invalid < results.original.issues,
      recommendation: 'Use enhanced validator for better accuracy and fewer false positives'
    }
  };
  
  await fs.writeFile(
    'scripts/ascii-validation/comparison-report.json',
    JSON.stringify(comparisonReport, null, 2)
  );
  
  console.log('Comparison report saved to: scripts/ascii-validation/comparison-report.json');
}

// Run the test
testValidators().catch(console.error);