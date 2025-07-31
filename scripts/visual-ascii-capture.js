#!/usr/bin/env node

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

async function captureASCIIDiagram(markdownFile, outputDir = './ascii-screenshots') {
    // Create output directory
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    // Read the markdown file
    const content = fs.readFileSync(markdownFile, 'utf8');
    
    // Extract ASCII diagrams (content between ``` blocks)
    const diagrams = [];
    const regex = /```(?:\w*\n)?([\s\S]*?)```/g;
    let match;
    let diagramIndex = 0;
    
    while ((match = regex.exec(content)) !== null) {
        const diagram = match[1];
        // Check if it looks like an ASCII diagram (contains box drawing characters)
        if (diagram.match(/[┌┐└┘─│┼├┤┬┴╭╮╰╯═║╔╗╚╝╠╣╦╩╬]/)) {
            diagrams.push({
                index: diagramIndex++,
                content: diagram.trim(),
                startPos: match.index
            });
        }
    }

    if (diagrams.length === 0) {
        console.log('No ASCII diagrams found in', markdownFile);
        return;
    }

    console.log(`Found ${diagrams.length} ASCII diagram(s) in ${markdownFile}`);

    // Launch browser
    const browser = await chromium.launch({ 
        headless: true 
    });
    
    const page = await browser.newPage();

    for (const diagram of diagrams) {
        // Create HTML for this specific diagram
        const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>ASCII Diagram ${diagram.index}</title>
    <style>
        body {
            margin: 0;
            padding: 20px;
            background: white;
            font-family: ui-monospace, SFMono-Regular, SF Mono, Consolas, Liberation Mono, Menlo, monospace;
        }
        pre {
            margin: 0;
            padding: 20px;
            background: #f6f8fa;
            border: 1px solid #d1d5da;
            border-radius: 6px;
            font-size: 14px;
            line-height: 1.45;
            overflow: visible;
            white-space: pre;
        }
        /* Add visual guides for debugging */
        .debug-mode pre {
            position: relative;
        }
        .debug-mode pre::after {
            content: '';
            position: absolute;
            right: 0;
            top: 0;
            bottom: 0;
            width: 1px;
            background: red;
            opacity: 0.5;
        }
    </style>
</head>
<body>
    <pre id="diagram">${escapeHtml(diagram.content)}</pre>
</body>
</html>`;

        // Navigate to the HTML
        await page.setContent(html);
        
        // Wait for rendering
        await page.waitForTimeout(100);

        // Take screenshot of just the diagram
        const element = await page.$('pre');
        const outputPath = path.join(outputDir, `${path.basename(markdownFile, '.md')}-diagram-${diagram.index}.png`);
        
        await element.screenshot({ 
            path: outputPath,
            type: 'png'
        });

        console.log(`Captured diagram ${diagram.index} to ${outputPath}`);

        // Also create a debug version with alignment guides
        await page.evaluate(() => {
            document.body.classList.add('debug-mode');
        });
        
        const debugPath = path.join(outputDir, `${path.basename(markdownFile, '.md')}-diagram-${diagram.index}-debug.png`);
        await element.screenshot({ 
            path: debugPath,
            type: 'png'
        });

        console.log(`Captured debug version to ${debugPath}`);

        // Analyze the diagram for alignment issues
        const analysis = await page.evaluate(() => {
            const pre = document.querySelector('pre');
            const lines = pre.textContent.split('\n').filter(line => line.length > 0);
            
            const lineLengths = lines.map(line => line.length);
            const maxLength = Math.max(...lineLengths);
            const minLength = Math.min(...lineLengths);
            
            // Check if all lines have same visual width
            const range = document.createRange();
            const lineWidths = [];
            
            lines.forEach((line, i) => {
                const lineElement = document.createElement('span');
                lineElement.textContent = line;
                lineElement.style.position = 'absolute';
                lineElement.style.visibility = 'hidden';
                lineElement.style.whiteSpace = 'pre';
                lineElement.style.font = window.getComputedStyle(pre).font;
                document.body.appendChild(lineElement);
                lineWidths.push(lineElement.offsetWidth);
                document.body.removeChild(lineElement);
            });
            
            const maxWidth = Math.max(...lineWidths);
            const minWidth = Math.min(...lineWidths);
            
            return {
                lineLengths,
                maxLength,
                minLength,
                lengthVariance: maxLength - minLength,
                lineWidths,
                maxWidth,
                minWidth,
                widthVariance: maxWidth - minWidth,
                hasAlignmentIssues: (maxWidth - minWidth) > 2 // Allow 2px tolerance
            };
        });

        console.log('\nDiagram Analysis:');
        console.log(`  Character lengths: ${analysis.minLength}-${analysis.maxLength} (variance: ${analysis.lengthVariance})`);
        console.log(`  Visual widths: ${analysis.minWidth}px-${analysis.maxWidth}px (variance: ${analysis.widthVariance}px)`);
        console.log(`  Alignment issues: ${analysis.hasAlignmentIssues ? 'YES' : 'NO'}`);
        
        if (analysis.hasAlignmentIssues) {
            console.log('\n  Line-by-line analysis:');
            analysis.lineLengths.forEach((len, i) => {
                if (len !== analysis.maxLength) {
                    console.log(`    Line ${i + 1}: ${len} chars (${analysis.maxLength - len} short)`);
                }
            });
        }
        console.log('');
    }

    await browser.close();
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

// CLI usage
if (require.main === module) {
    const args = process.argv.slice(2);
    if (args.length === 0) {
        console.log('Usage: node visual-ascii-capture.js <markdown-file> [output-dir]');
        process.exit(1);
    }

    const markdownFile = args[0];
    const outputDir = args[1] || './ascii-screenshots';

    captureASCIIDiagram(markdownFile, outputDir)
        .then(() => console.log('Done!'))
        .catch(err => {
            console.error('Error:', err);
            process.exit(1);
        });
}

module.exports = { captureASCIIDiagram };