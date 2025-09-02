# update-code-links

Update all code block links in the wiki to use the latest commit from the system-agent main branch, ensuring all references use permalinks that won't break.

## Usage

Ask Claude: "Please run the update-code-links command to update all code links to the latest commit"

Or simply: "Update all code links to latest"

## Description

This command scans all markdown files in the wiki for GitHub links to the antimetal/system-agent repository and updates them to use the latest commit hash from the main branch. It ensures all code references use permalinks that won't break when the code changes.

## What it does

1. **Fetches the latest commit hash** from the system-agent main branch
2. **Scans all markdown files** for existing GitHub links to system-agent
3. **Updates commit hashes** in all links to the latest version
4. **Verifies line number ranges** are still accurate (adjusts if code moved)
5. **Updates code blocks** if the referenced implementation has changed
6. **Provides a summary report** of all changes made

## Execution Steps

When this command is invoked, Claude should:

1. **Check current status** of code links:
   ```bash
   cd /Users/john/am/system-agent-wiki && ./scripts/update-code-links.sh
   ```

2. **Get the latest commit hash** from system-agent:
   ```bash
   cd ~/am/system-agent && git fetch origin && git rev-parse origin/main
   ```

3. **Update all outdated links** in each file:
   - Use `Edit` or `MultiEdit` tool to replace old commit hashes with the new one
   - For files with multiple links, use `MultiEdit` with `replace_all: true`
   - Pattern to replace: `blob/[old-commit-hash]` → `blob/[new-commit-hash]`

4. **Verify line numbers** are still accurate:
   - For each updated link, check if the referenced code is still at the same lines
   - If code has moved, find the new line numbers and update them
   - Use `Grep` tool on system-agent repo to locate moved code

5. **Update code examples** if implementation changed:
   - Read the source file at the new commit
   - Compare with the example in the documentation
   - Update if there are significant changes

6. **Validate all changes**:
   ```bash
   npm run check:links
   ```

7. **Provide summary report** showing:
   - Number of files updated
   - Total links updated
   - Any links that needed line number adjustments
   - Any broken links found

## Example Output

```
📊 Code Link Update Report
==========================
✅ Updated 15 files
📝 55 links updated to commit: abc123def456...
⚠️  2 links needed line number adjustments
❌ 1 link removed (file no longer exists)

Files updated:
- Container-Monitoring.md (5 links)
- Cgroup/CPU-Collector.md (2 links)
- API-Reference.md (8 links)
...

All links now use permalinks with commit: abc123def456...
```

## Options

While this command runs automatically, you can also:

- **Dry run**: Check what would be updated without making changes
- **Specific files**: Update only certain files if needed
- **Verify only**: Just check if line numbers are still accurate

## Related Commands

- `/check-links` - Validate all links in the documentation
- `/analyze-wiki` - Full wiki structure analysis

## Manual Process

If you prefer to run this manually:

1. Check current status:
   ```bash
   npm run check:code-links
   ```

2. Update all links to latest commit
3. Verify line ranges are accurate
4. Update code examples if needed
5. Run validation:
   ```bash
   npm run check:links
   ```

## Notes

- Always creates permalinks with specific commit hashes
- Preserves line number ranges when possible
- Updates code examples to match current implementation
- Follows the Code Link Policy defined in CLAUDE.md