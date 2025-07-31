#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { execSync } = require('child_process');

/**
 * Test runner that validates ASCII diagrams and creates visual captures
 * for verification
 */

async function runTests() {
    const testFiles = [
        { file: 'test-cases/valid-diagrams.md', shouldPass: true },
        { file: 'test-cases/invalid-diagrams.md', shouldPass: false },
        { file: '../../Cloud-Providers.md', shouldPass: false } // Known to have issues
    ];

    console.log('Running ASCII validation tests with visual verification...\n');

    for (const test of testFiles) {
        const filePath = path.join(__dirname, test.file);
        const fileName = path.basename(test.file);
        
        console.log(`\n========== Testing ${fileName} ==========`);
        console.log(`Expected: ${test.shouldPass ? 'PASS' : 'FAIL'}`);
        
        // Run validator
        let validatorResult;
        try {
            validatorResult = execSync(`node ${__dirname}/reliable-validator.js ${filePath}`, {
                encoding: 'utf8'
            });
            console.log('Validator: PASSED ✅');
        } catch (error) {
            console.log('Validator: FAILED ❌');
            validatorResult = error.stdout || error.message;
        }
        
        console.log('\nValidator Output:');
        console.log(validatorResult);
        
        // Run visual capture
        console.log('\nGenerating visual captures...');
        try {
            const visualOutput = execSync(`node ../visual-ascii-capture.js ${filePath} test-visual-output`, {
                encoding: 'utf8',
                cwd: __dirname
            });
            console.log(visualOutput);
        } catch (error) {
            console.log('Visual capture failed:', error.message);
        }
    }
    
    console.log('\n\nVisual captures saved to: scripts/ascii-validation/test-visual-output/');
    console.log('Review these images to verify validator accuracy.');
}

// Additional function to test specific diagrams
async function testSpecificDiagram(markdown) {
    const tempFile = path.join(__dirname, 'temp-test.md');
    await fs.writeFile(tempFile, markdown);
    
    try {
        const result = execSync(`node ${__dirname}/reliable-validator.js ${tempFile}`, {
            encoding: 'utf8'
        });
        console.log('PASSED:', result);
        return { passed: true, output: result };
    } catch (error) {
        console.log('FAILED:', error.stdout || error.message);
        return { passed: false, output: error.stdout || error.message };
    } finally {
        await fs.unlink(tempFile).catch(() => {});
    }
}

// Test the Cloud Providers diagram specifically
async function testCloudProvidersDiagram() {
    console.log('\n========== Cloud Providers Diagram Test ==========');
    
    const diagram = `
\`\`\`
┌─────────────────────────────────────────────────────────────┐
│                      Provider Factory                       │
│                                                             │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐            │
│  │   Auto     │  │  Provider  │  │  Provider  │            │
│  │  Detect    │─▶│  Registry  │─▶│  Instance  │            │
│  └────────────┘  └────────────┘  └────────────┘            │
│                                                             │
│  ┌───────────────────────────────────────────────────────┐  │
│  │                   Available Providers                  │  │
│  │                                                        │  │
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  │  │
│  │  │   EKS   │  │   GKE   │  │   AKS   │  │  KIND   │  │  │
│  │  │  (AWS)  │  │ (Google)│  │ (Azure) │  │ (Local) │  │  │
│  │  └─────────┘  └─────────┘  └─────────┘  └─────────┘  │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
\`\`\`
`;

    const result = await testSpecificDiagram(diagram);
    console.log('\nThis diagram has misaligned right edges but currently passes validation.');
    console.log('Lines 10-14 are 2-3 characters shorter than the others.');
}

// Main
if (require.main === module) {
    runTests().then(() => {
        return testCloudProvidersDiagram();
    }).catch(console.error);
}

module.exports = { testSpecificDiagram };