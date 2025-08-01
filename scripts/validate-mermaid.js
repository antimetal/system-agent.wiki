#!/usr/bin/env node

const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m'
};

// Extract Mermaid diagrams from markdown content
function extractMermaidDiagrams(content, filePath) {
  const diagrams = [];
  const mermaidRegex = /```mermaid\n([\s\S]*?)```/g;
  let match;
  let index = 1;

  while ((match = mermaidRegex.exec(content)) !== null) {
    const diagram = match[1].trim();
    const lineNumber = content.substring(0, match.index).split('\n').length;
    diagrams.push({
      content: diagram,
      filePath,
      lineNumber,
      index
    });
    index++;
  }

  return diagrams;
}

// Validate a single Mermaid diagram
async function validateDiagram(diagram) {
  const tempFile = path.join(__dirname, `temp_mermaid_${Date.now()}_${Math.random()}.mmd`);
  const tempOutput = path.join(__dirname, `temp_output_${Date.now()}_${Math.random()}.svg`);
  
  try {
    // Write diagram to temp file
    await fs.writeFile(tempFile, diagram.content, 'utf8');
    
    // Try to parse with mmdc (mermaid-cli)
    const { stdout, stderr } = await execAsync(`npx mmdc -i ${tempFile} -o ${tempOutput} -q`, {
      timeout: 10000
    });
    
    // Clean up temp files
    await fs.unlink(tempFile).catch(() => {});
    await fs.unlink(tempOutput).catch(() => {});
    
    // Check if stderr contains warnings or errors
    if (stderr && (stderr.includes('Error') || stderr.includes('error'))) {
      return {
        valid: false,
        error: stderr.trim()
      };
    }
    
    return {
      valid: true,
      error: null
    };
  } catch (error) {
    // Clean up temp files
    await fs.unlink(tempFile).catch(() => {});
    await fs.unlink(tempOutput).catch(() => {});
    
    // Extract meaningful error message
    let errorMessage = error.stderr || error.stdout || error.message || 'Unknown error';
    
    // Clean up common error patterns
    if (errorMessage.includes('Error: ')) {
      const errorMatch = errorMessage.match(/Error: ([^\n]+)/);
      if (errorMatch) {
        errorMessage = errorMatch[1].trim();
      }
    } else if (errorMessage.includes('Parse error')) {
      const parseErrorMatch = errorMessage.match(/Parse error on line \d+:([^\n]+)/);
      if (parseErrorMatch) {
        errorMessage = `Parse error: ${parseErrorMatch[1].trim()}`;
      }
    } else if (errorMessage.includes('Syntax error')) {
      const syntaxMatch = errorMessage.match(/Syntax error in graph[^\n]*:([^\n]+)/);
      if (syntaxMatch) {
        errorMessage = `Syntax error: ${syntaxMatch[1].trim()}`;
      }
    }
    
    // Remove ANSI color codes
    errorMessage = errorMessage.replace(/\x1b\[[0-9;]*m/g, '');
    
    return {
      valid: false,
      error: errorMessage.split('\n')[0] // Just first line of error
    };
  }
}

// Find all markdown files
async function findMarkdownFiles(dir) {
  const files = [];
  
  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      
      // Skip certain directories
      if (entry.isDirectory()) {
        if (['.git', 'node_modules', '.github'].includes(entry.name)) {
          continue;
        }
        await walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        files.push(fullPath);
      }
    }
  }
  
  await walk(dir);
  return files;
}

// Main validation function
async function validateAllMermaidDiagrams() {
  console.log(`${colors.cyan}🔍 Mermaid Diagram Validator${colors.reset}\n`);
  
  const rootDir = path.resolve(__dirname, '..');
  const files = await findMarkdownFiles(rootDir);
  
  let totalDiagrams = 0;
  let validDiagrams = 0;
  let invalidDiagrams = 0;
  const errors = [];
  
  for (const file of files) {
    const relativePath = path.relative(rootDir, file);
    const content = await fs.readFile(file, 'utf8');
    const diagrams = extractMermaidDiagrams(content, relativePath);
    
    if (diagrams.length > 0) {
      console.log(`\n${colors.blue}📄 ${relativePath}${colors.reset}`);
      
      for (const diagram of diagrams) {
        totalDiagrams++;
        process.stdout.write(`  ${colors.dim}Diagram #${diagram.index} (line ${diagram.lineNumber})...${colors.reset} `);
        
        const result = await validateDiagram(diagram);
        
        if (result.valid) {
          console.log(`${colors.green}✓ Valid${colors.reset}`);
          validDiagrams++;
        } else {
          console.log(`${colors.red}✗ Invalid${colors.reset}`);
          console.log(`    ${colors.red}Error: ${result.error}${colors.reset}`);
          invalidDiagrams++;
          errors.push({
            file: relativePath,
            line: diagram.lineNumber,
            index: diagram.index,
            error: result.error
          });
        }
      }
    }
  }
  
  // Summary
  console.log(`\n${colors.cyan}═══════════════════════════════════════${colors.reset}`);
  console.log(`${colors.cyan}Summary:${colors.reset}`);
  console.log(`  Total diagrams: ${totalDiagrams}`);
  console.log(`  ${colors.green}Valid: ${validDiagrams}${colors.reset}`);
  console.log(`  ${colors.red}Invalid: ${invalidDiagrams}${colors.reset}`);
  
  if (errors.length > 0) {
    console.log(`\n${colors.red}Errors found:${colors.reset}`);
    errors.forEach((err, index) => {
      console.log(`\n${index + 1}. ${err.file}:${err.line} (Diagram #${err.index})`);
      console.log(`   ${colors.red}${err.error}${colors.reset}`);
    });
    process.exit(1);
  } else {
    console.log(`\n${colors.green}✅ All Mermaid diagrams are valid!${colors.reset}`);
  }
}

// Check for specific file argument
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length > 0) {
    // Validate specific file
    const filePath = args[0];
    const absolutePath = path.resolve(filePath);
    
    try {
      const content = await fs.readFile(absolutePath, 'utf8');
      const diagrams = extractMermaidDiagrams(content, filePath);
      
      if (diagrams.length === 0) {
        console.log(`${colors.yellow}No Mermaid diagrams found in ${filePath}${colors.reset}`);
        return;
      }
      
      console.log(`${colors.cyan}🔍 Validating Mermaid diagrams in ${filePath}${colors.reset}\n`);
      
      let hasErrors = false;
      for (const diagram of diagrams) {
        process.stdout.write(`Diagram #${diagram.index} (line ${diagram.lineNumber})... `);
        const result = await validateDiagram(diagram);
        
        if (result.valid) {
          console.log(`${colors.green}✓ Valid${colors.reset}`);
        } else {
          console.log(`${colors.red}✗ Invalid${colors.reset}`);
          console.log(`  ${colors.red}Error: ${result.error}${colors.reset}`);
          hasErrors = true;
        }
      }
      
      if (hasErrors) {
        process.exit(1);
      }
    } catch (error) {
      console.error(`${colors.red}Error reading file: ${error.message}${colors.reset}`);
      process.exit(1);
    }
  } else {
    // Validate all files
    await validateAllMermaidDiagrams();
  }
}

// Run the validator
main().catch(error => {
  console.error(`${colors.red}Error: ${error.message}${colors.reset}`);
  process.exit(1);
});