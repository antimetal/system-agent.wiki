#!/usr/bin/env node

/**
 * ASCII Diagram Generator for System Agent Wiki
 * 
 * This tool helps generate ASCII diagrams that are compatible with the wiki's
 * ASCII validation rules (simple arrows only, consistent box widths).
 */

class AsciiDiagramGenerator {
  constructor() {
    // Unicode box drawing characters
    this.chars = {
      topLeft: '┌',
      topRight: '┐',
      bottomLeft: '└',
      bottomRight: '┘',
      horizontal: '─',
      vertical: '│',
      cross: '┼',
      teeDown: '┬',
      teeUp: '┴',
      teeRight: '├',
      teeLeft: '┤'
    };
  }

  /**
   * Create a box with consistent width
   */
  createBox(text, options = {}) {
    const padding = options.padding ?? 1;
    const minWidth = options.minWidth ?? text.length + (padding * 2);
    
    // Split text into lines
    const lines = text.split('\n');
    const maxLineLength = Math.max(...lines.map(l => l.length));
    const boxWidth = Math.max(minWidth, maxLineLength + (padding * 2));
    
    // Create the box
    const result = [];
    
    // Top border
    result.push(this.chars.topLeft + this.chars.horizontal.repeat(boxWidth) + this.chars.topRight);
    
    // Empty padding lines at top
    for (let i = 0; i < padding; i++) {
      result.push(this.chars.vertical + ' '.repeat(boxWidth) + this.chars.vertical);
    }
    
    // Content lines
    lines.forEach(line => {
      const leftPadding = Math.floor((boxWidth - line.length) / 2);
      const rightPadding = boxWidth - line.length - leftPadding;
      result.push(this.chars.vertical + ' '.repeat(leftPadding) + line + ' '.repeat(rightPadding) + this.chars.vertical);
    });
    
    // Empty padding lines at bottom
    for (let i = 0; i < padding; i++) {
      result.push(this.chars.vertical + ' '.repeat(boxWidth) + this.chars.vertical);
    }
    
    // Bottom border
    result.push(this.chars.bottomLeft + this.chars.horizontal.repeat(boxWidth) + this.chars.bottomRight);
    
    return result.join('\n');
  }

  /**
   * Create a horizontal flow diagram
   */
  createHorizontalFlow(items, options = {}) {
    // Handle items that might have newlines
    const processedItems = items.map(item => {
      // Replace literal \n with actual newlines
      if (typeof item === 'string') {
        return item.replace(/\\n/g, '\n');
      }
      return item;
    });
    
    const boxes = processedItems.map(item => this.createBox(item, options));
    const boxLines = boxes.map(box => box.split('\n'));
    const maxHeight = Math.max(...boxLines.map(lines => lines.length));
    
    const result = [];
    
    for (let i = 0; i < maxHeight; i++) {
      const lineParts = [];
      
      for (let j = 0; j < boxLines.length; j++) {
        const line = boxLines[j][i] || ' '.repeat(boxLines[j][0].length);
        lineParts.push(line);
        
        // Add arrow between boxes
        if (j < boxLines.length - 1) {
          if (i === Math.floor(maxHeight / 2)) {
            lineParts.push(' --> ');
          } else {
            lineParts.push('     ');
          }
        }
      }
      
      result.push(lineParts.join(''));
    }
    
    return result.join('\n');
  }

  /**
   * Create a vertical flow diagram
   */
  createVerticalFlow(items, options = {}) {
    const boxes = items.map(item => this.createBox(item, options));
    const result = [];
    
    for (let i = 0; i < boxes.length; i++) {
      result.push(boxes[i]);
      
      if (i < boxes.length - 1) {
        // Add vertical connector
        const boxWidth = boxes[i].split('\n')[0].length;
        const center = Math.floor(boxWidth / 2);
        result.push(' '.repeat(center) + 'v');
        result.push('');
      }
    }
    
    return result.join('\n');
  }

  /**
   * Create a tree structure
   */
  createTree(root, children, options = {}) {
    const rootBox = this.createBox(root, options);
    const childBoxes = children.map(child => this.createBox(child, options));
    
    const rootLines = rootBox.split('\n');
    const rootWidth = rootLines[0].length;
    const rootCenter = Math.floor(rootWidth / 2);
    
    const result = [...rootLines];
    
    if (children.length === 0) {
      return result.join('\n');
    }
    
    // Add vertical connector
    result.push(' '.repeat(rootCenter) + this.chars.vertical);
    
    if (children.length === 1) {
      // Single child - simple vertical connection
      result.push(' '.repeat(rootCenter) + 'v');
      result.push('');
      
      // Center the child under the root
      const childLines = childBoxes[0].split('\n');
      const childWidth = childLines[0].length;
      const childOffset = rootCenter - Math.floor(childWidth / 2);
      
      childLines.forEach(line => {
        result.push(' '.repeat(Math.max(0, childOffset)) + line);
      });
    } else {
      // Multiple children - arrange horizontally with spacing
      const spacing = 4;
      
      // Calculate total width needed
      const childWidths = childBoxes.map(box => box.split('\n')[0].length);
      const totalWidth = childWidths.reduce((sum, w) => sum + w, 0) + (spacing * (children.length - 1));
      
      // Create horizontal line for branching
      const branchStart = Math.max(0, rootCenter - Math.floor(totalWidth / 2));
      const branchLine = ' '.repeat(branchStart) + this.chars.horizontal.repeat(totalWidth);
      result.push(branchLine);
      
      // Calculate arrow positions
      let currentX = branchStart;
      const arrowLine = ' '.repeat(branchStart + totalWidth).split('');
      
      for (let i = 0; i < childBoxes.length; i++) {
        const childCenter = currentX + Math.floor(childWidths[i] / 2);
        if (childCenter < arrowLine.length) {
          arrowLine[childCenter] = 'v';
        }
        currentX += childWidths[i] + spacing;
      }
      
      result.push(arrowLine.join(''));
      result.push('');
      
      // Add child boxes side by side
      const maxChildHeight = Math.max(...childBoxes.map(box => box.split('\n').length));
      
      for (let row = 0; row < maxChildHeight; row++) {
        let line = ' '.repeat(branchStart);
        
        for (let i = 0; i < childBoxes.length; i++) {
          const childLines = childBoxes[i].split('\n');
          line += childLines[row] || ' '.repeat(childWidths[i]);
          
          if (i < children.length - 1) {
            line += ' '.repeat(spacing);
          }
        }
        
        result.push(line);
      }
    }
    
    return result.join('\n');
  }

  /**
   * Create a component architecture diagram
   */
  createComponentDiagram(components) {
    // components = { name, inputs: [], outputs: [], position: {x, y} }
    let result = [];
    const grid = {};
    
    // Place components on grid
    components.forEach(comp => {
      const box = this.createBox(comp.name);
      const lines = box.split('\n');
      const pos = comp.position || { x: 0, y: 0 };
      
      lines.forEach((line, i) => {
        const y = pos.y + i;
        if (!grid[y]) grid[y] = [];
        grid[y].push({ x: pos.x, text: line });
      });
    });
    
    // Convert grid to lines
    const yKeys = Object.keys(grid).map(Number).sort((a, b) => a - b);
    
    yKeys.forEach(y => {
      const items = grid[y].sort((a, b) => a.x - b.x);
      let line = '';
      let lastEnd = 0;
      
      items.forEach(item => {
        if (item.x > lastEnd) {
          line += ' '.repeat(item.x - lastEnd);
        }
        line += item.text;
        lastEnd = line.length;
      });
      
      result.push(line);
    });
    
    return result.join('\n');
  }

  /**
   * Create from simple DSL
   */
  createFromDSL(dsl) {
    dsl = dsl.trim();
    
    // Horizontal flow: A -> B -> C
    if (dsl.includes('->')) {
      const items = dsl.split('->').map(s => s.trim());
      return this.createHorizontalFlow(items);
    }
    
    // Vertical flow: A | B | C
    if (dsl.includes('|')) {
      const items = dsl.split('|').map(s => s.trim());
      return this.createVerticalFlow(items);
    }
    
    // Tree: Root => Child1, Child2
    if (dsl.includes('=>')) {
      const [root, childrenStr] = dsl.split('=>').map(s => s.trim());
      const children = childrenStr.split(',').map(s => s.trim());
      return this.createTree(root, children);
    }
    
    // Default to single box
    return this.createBox(dsl);
  }
}

// CLI interface
if (require.main === module) {
  const generator = new AsciiDiagramGenerator();
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('ASCII Diagram Generator for System Agent Wiki');
    console.log('\nUsage:');
    console.log('  node ascii-diagram-generator.js <command> [options]');
    console.log('\nCommands:');
    console.log('  box <text>                    Create a single box');
    console.log('  flow <item1> <item2> ...      Create horizontal flow');
    console.log('  vflow <item1> <item2> ...     Create vertical flow');
    console.log('  tree <root> <child1> ...      Create tree structure');
    console.log('  dsl "<expression>"            Create from DSL expression');
    console.log('\nDSL Examples:');
    console.log('  "A -> B -> C"                 Horizontal flow');
    console.log('  "A | B | C"                   Vertical flow');
    console.log('  "Root => Child1, Child2"      Tree structure');
    console.log('\nExamples:');
    console.log('  npm run diagram:box "Component A"');
    console.log('  npm run diagram:flow "API" "Controller" "Store"');
    console.log('  npm run diagram:tree "Manager" "Worker 1" "Worker 2"');
    console.log('  npm run diagram:dsl "Input -> Process -> Output"');
    process.exit(0);
  }
  
  const command = args[0];
  const params = args.slice(1);
  
  let result;
  try {
    switch (command) {
      case 'box':
        result = generator.createBox(params.join(' '));
        break;
      
      case 'flow':
        result = generator.createHorizontalFlow(params);
        break;
      
      case 'vflow':
        result = generator.createVerticalFlow(params);
        break;
      
      case 'tree':
        if (params.length < 1) {
          console.error('Tree requires at least a root node');
          process.exit(1);
        }
        result = generator.createTree(params[0], params.slice(1));
        break;
      
      case 'dsl':
        result = generator.createFromDSL(params.join(' '));
        break;
      
      default:
        console.error(`Unknown command: ${command}`);
        process.exit(1);
    }
    
    console.log(result);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

module.exports = AsciiDiagramGenerator;