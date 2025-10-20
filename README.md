# Antimetal System Agent Wiki

This repository contains the documentation for the [Antimetal System Agent](https://github.com/antimetal/system-agent).

**📖 View the wiki**: https://github.com/antimetal/system-agent/wiki

## For Contributors

### Quick Start

```bash
# 1. Clone the wiki repository
git clone https://github.com/antimetal/system-agent.wiki.git
cd system-agent.wiki

# 2. Install dependencies and setup pre-commit hooks
npm install
npm run hooks:install

# 3. Make your changes to .md files

# 4. Check your work (pre-commit hook also does this automatically)
npm run check:all

# 5. Commit and push
git add .
git commit -m "Your change description"
git push origin master
```

### Available Commands

```bash
npm run check:all           # Run all quality checks
npm run lint:markdown:fix   # Auto-fix formatting issues
npm run analyze:structure   # Analyze wiki structure and find issues
npm run check:code-links    # Verify code links are current
npm run hooks:install       # Install git pre-commit hooks
```

Run `npm run` to see all available commands.

### Pre-commit Hook

After running `npm run hooks:install`, every commit is automatically checked for:

- ❌ **Blocks commit**: `.md` extensions in wiki links (use `[Link](Page)` not `[Link](Page.md)`)
- ⚠️ **Warns**: Historical references ("previously known as", "In v1.0", etc.)
- 🔧 **Shows**: Markdownlint issues

### Documentation Standards

See [CLAUDE.md](CLAUDE.md) for complete style guide and conventions.

Key points:

- Wiki links: `[Text](Page-Name)` (no `.md` extension)
- Code blocks: Always specify language (` ```go `, ` ```yaml `, ` ```bash `)
- Current state only: Don't document history, document what exists now
- Code references: Use permalinks with commit hashes

### Tools & Quality

This wiki uses automated quality tools:

- **markdownlint**: Consistent formatting
- **markdown-link-check**: Validate links
- **Vale**: Style guide enforcement
- **Mermaid validator**: Diagram syntax checking
- **Wiki analyzer**: Structure and navigation validation

See [README-DOCS.md](README-DOCS.md) for detailed tool documentation.

### Need Help?

- 📚 [Documentation Tools Guide](README-DOCS.md)
- 📋 [Documentation Status](DOCUMENTATION-STATUS.md)
- 📖 [Style Guide](CLAUDE.md)
- 🔍 [Recent Audit Report](AUDIT-REPORT-2025-10-20.md)

## Repository Structure

```text
.
├── *.md                    # Wiki pages
├── Cgroup/                 # Cgroup collector documentation
├── Memory-Monitoring/      # Memory monitoring documentation
├── scripts/                # Maintenance scripts
│   ├── analyze-wiki.js     # Structure analyzer
│   ├── validate-mermaid.js # Diagram validator
│   └── update-code-links.sh # Code link checker
├── .husky/                 # Git hooks
│   ├── pre-commit          # Pre-commit validation
│   └── install.sh          # Hook installation script
├── CLAUDE.md               # Complete style guide
├── README-DOCS.md          # Tool documentation
└── package.json            # Scripts and dependencies
```

## Maintenance

- **Pre-commit hooks**: Prevent common issues automatically
- **Quarterly audits**: Comprehensive review every 3 months
- **Code link updates**: Check when system-agent is updated

See [DOCUMENTATION-STATUS.md](DOCUMENTATION-STATUS.md) for current health status.

---

**Questions?** Open an issue in the [main repository](https://github.com/antimetal/system-agent/issues).
