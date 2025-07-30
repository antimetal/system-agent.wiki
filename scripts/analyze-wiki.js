#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Analyze wiki structure and find issues
 */
class WikiAnalyzer {
  constructor() {
    this.files = [];
    this.links = new Map();
    this.backlinks = new Map();
    this.issues = [];
  }

  analyze() {
    console.log('🔍 Analyzing Wiki Structure...\n');
    
    this.findMarkdownFiles();
    this.extractLinks();
    this.findBrokenLinks();
    this.findOrphanedFiles();
    this.analyzeNavigationStructure();
    this.generateReport();
  }

  findMarkdownFiles() {
    const files = fs.readdirSync('.')
      .filter(file => file.endsWith('.md') && !file.startsWith('.'))
      .sort();
    
    this.files = files;
    console.log(`📁 Found ${files.length} markdown files`);
  }

  extractLinks() {
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    
    this.files.forEach(file => {
      const content = fs.readFileSync(file, 'utf-8');
      const fileLinks = [];
      
      let match;
      while ((match = linkRegex.exec(content)) !== null) {
        const [, linkText, linkTarget] = match;
        
        // Only process internal wiki links (not URLs or anchors)
        if (!linkTarget.startsWith('http') && !linkTarget.startsWith('#')) {
          fileLinks.push({
            text: linkText,
            target: linkTarget,
            line: content.substring(0, match.index).split('\n').length
          });
          
          // Track backlinks
          if (!this.backlinks.has(linkTarget)) {
            this.backlinks.set(linkTarget, []);
          }
          this.backlinks.get(linkTarget).push({
            file,
            text: linkText,
            line: content.substring(0, match.index).split('\n').length
          });
        }
      }
      
      this.links.set(file, fileLinks);
    });
  }

  findBrokenLinks() {
    const existingFiles = new Set(this.files.map(f => f.replace('.md', '')));
    const brokenLinks = [];
    
    this.links.forEach((fileLinks, file) => {
      fileLinks.forEach(link => {
        if (!existingFiles.has(link.target)) {
          brokenLinks.push({
            file,
            ...link
          });
        }
      });
    });
    
    if (brokenLinks.length > 0) {
      this.issues.push({
        type: 'broken_links',
        count: brokenLinks.length,
        items: brokenLinks
      });
    }
  }

  findOrphanedFiles() {
    const linkedFiles = new Set();
    
    // Add Home.md as always referenced (entry point)
    linkedFiles.add('Home');
    
    // Collect all linked files
    this.links.forEach(fileLinks => {
      fileLinks.forEach(link => {
        linkedFiles.add(link.target);
      });
    });
    
    const orphaned = this.files
      .map(f => f.replace('.md', ''))
      .filter(f => !linkedFiles.has(f) && f !== 'Home')
      .filter(f => !f.startsWith('CLAUDE')); // Ignore CLAUDE.md files
    
    if (orphaned.length > 0) {
      this.issues.push({
        type: 'orphaned',
        count: orphaned.length,
        items: orphaned.map(f => f + '.md')
      });
    }
  }

  analyzeNavigationStructure() {
    // Check if Home.md exists and analyze its structure
    if (!this.files.includes('Home.md')) {
      this.issues.push({
        type: 'missing_home',
        count: 1,
        items: ['Home.md is missing - this is the main navigation page']
      });
      return;
    }

    const homeContent = fs.readFileSync('Home.md', 'utf-8');
    const homeLinks = this.links.get('Home.md') || [];
    
    // Check for navigation sections
    const hasQuickLinks = homeContent.includes('Quick Links');
    const hasDocStructure = homeContent.includes('Documentation Structure');
    
    const navIssues = [];
    if (!hasQuickLinks) navIssues.push('Missing Quick Links section');
    if (!hasDocStructure) navIssues.push('Missing Documentation Structure section');
    
    if (navIssues.length > 0) {
      this.issues.push({
        type: 'navigation_structure',
        count: navIssues.length,
        items: navIssues
      });
    }
  }

  generateReport() {
    console.log('\n' + '='.repeat(60));
    console.log('📊 WIKI ANALYSIS REPORT');
    console.log('='.repeat(60));
    
    // Summary statistics
    const totalLinks = Array.from(this.links.values()).flat().length;
    const totalBacklinks = Array.from(this.backlinks.values()).flat().length;
    
    console.log(`📄 Files: ${this.files.length}`);
    console.log(`🔗 Internal links: ${totalLinks}`);
    console.log(`🔙 Backlinks: ${totalBacklinks}`);
    console.log(`⚠️  Issues found: ${this.issues.length}\n`);
    
    // Report issues
    if (this.issues.length === 0) {
      console.log('✅ No issues found! Wiki structure looks good.');
      return;
    }
    
    this.issues.forEach(issue => {
      switch (issue.type) {
        case 'broken_links':
          console.log(`❌ BROKEN LINKS (${issue.count})`);
          console.log('-'.repeat(40));
          
          // Group by target for cleaner display
          const byTarget = new Map();
          issue.items.forEach(item => {
            if (!byTarget.has(item.target)) {
              byTarget.set(item.target, []);
            }
            byTarget.get(item.target).push(item);
          });
          
          byTarget.forEach((refs, target) => {
            console.log(`  📄 Missing: ${target}.md`);
            refs.forEach(ref => {
              console.log(`    ↳ Referenced in ${ref.file}:${ref.line} as "${ref.text}"`);
            });
            console.log();
          });
          break;
          
        case 'orphaned':
          console.log(`🏝️  ORPHANED FILES (${issue.count})`);
          console.log('-'.repeat(40));
          issue.items.forEach(file => {
            console.log(`  📄 ${file} - not linked from any other page`);
          });
          console.log();
          break;
          
        case 'navigation_structure':
          console.log(`🧭 NAVIGATION ISSUES (${issue.count})`);
          console.log('-'.repeat(40));
          issue.items.forEach(item => {
            console.log(`  ⚠️  ${item}`);
          });
          console.log();
          break;
          
        case 'missing_home':
          console.log(`🏠 MISSING HOME PAGE`);
          console.log('-'.repeat(40));
          console.log(`  ❌ Home.md is required as the main navigation page`);
          console.log();
          break;
      }
    });
    
    // Recommendations
    console.log('💡 RECOMMENDATIONS');
    console.log('-'.repeat(40));
    
    const brokenLinkIssue = this.issues.find(i => i.type === 'broken_links');
    if (brokenLinkIssue) {
      console.log(`  1. Create missing files or remove broken links`);
      console.log(`  2. Consider using 'npm run check:links' regularly`);
    }
    
    const orphanedIssue = this.issues.find(i => i.type === 'orphaned');
    if (orphanedIssue) {
      console.log(`  3. Link orphaned files from Home.md or other relevant pages`);
      console.log(`  4. Consider if orphaned files should be removed`);
    }
    
    console.log(`  5. Run 'npm run check:all' for comprehensive validation`);
    console.log(`  6. Use GitHub Actions for automated checking on commits`);
    
    console.log('\n' + '='.repeat(60));
  }
}

// Run analysis
const analyzer = new WikiAnalyzer();
analyzer.analyze();