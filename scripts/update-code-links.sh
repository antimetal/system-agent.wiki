#!/bin/bash

# update-code-links.sh
# Script to check and update GitHub permalinks in documentation to use the latest commit hash

set -e

WIKI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SYSTEM_AGENT_DIR="${HOME}/am/system-agent"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "🔍 Code Link Checker for System Agent Wiki"
echo "=========================================="
echo ""

# Check if system-agent directory exists
if [ ! -d "$SYSTEM_AGENT_DIR" ]; then
    echo -e "${RED}❌ System Agent repository not found at $SYSTEM_AGENT_DIR${NC}"
    echo "Please ensure the system-agent repository is cloned at ~/am/system-agent"
    exit 1
fi

# Get the current commit hash from system-agent
cd "$SYSTEM_AGENT_DIR"
CURRENT_COMMIT=$(git rev-parse HEAD)
echo -e "${GREEN}✓ Current system-agent commit: $CURRENT_COMMIT${NC}"
echo ""

# Find all markdown files in wiki
cd "$WIKI_DIR"
echo "📄 Scanning documentation files..."
MARKDOWN_FILES=$(find . -name "*.md" -type f | grep -v node_modules | sort)

# Count total files
TOTAL_FILES=$(echo "$MARKDOWN_FILES" | wc -l | tr -d ' ')
echo "Found $TOTAL_FILES markdown files"
echo ""

# Pattern to match GitHub links to system-agent
GITHUB_PATTERN="github\.com/antimetal/system-agent/blob/[0-9a-f]{40}"

# Track statistics
OUTDATED_COUNT=0
CURRENT_COUNT=0
FILES_WITH_OUTDATED=()

echo "🔗 Checking code links..."
echo "------------------------"

for file in $MARKDOWN_FILES; do
    # Check if file contains any GitHub links to system-agent
    if grep -q "$GITHUB_PATTERN" "$file" 2>/dev/null; then
        # Extract unique commit hashes from this file
        COMMITS=$(grep -o "$GITHUB_PATTERN" "$file" | sed 's/.*blob\///' | sort -u)
        
        FILE_STATUS="current"
        for commit in $COMMITS; do
            if [ "$commit" != "$CURRENT_COMMIT" ]; then
                FILE_STATUS="outdated"
                OUTDATED_COUNT=$((OUTDATED_COUNT + 1))
                FILES_WITH_OUTDATED+=("$file")
                echo -e "${YELLOW}⚠ $file has outdated commit: $commit${NC}"
                break
            fi
        done
        
        if [ "$FILE_STATUS" = "current" ]; then
            CURRENT_COUNT=$((CURRENT_COUNT + 1))
        fi
    fi
done

echo ""
echo "📊 Summary"
echo "========="
echo -e "${GREEN}✓ Files with current links: $CURRENT_COUNT${NC}"
echo -e "${YELLOW}⚠ Files with outdated links: $OUTDATED_COUNT${NC}"

if [ $OUTDATED_COUNT -gt 0 ]; then
    echo ""
    echo "📝 Files needing updates:"
    for file in "${FILES_WITH_OUTDATED[@]}"; do
        echo "   - $file"
    done
    
    echo ""
    echo "🔧 To update all links, you can use the following command:"
    echo ""
    echo "   find . -name '*.md' -type f -exec sed -i '' \\"
    echo "     's|github\.com/antimetal/system-agent/blob/[0-9a-f]\{40\}|github.com/antimetal/system-agent/blob/$CURRENT_COMMIT|g' {} \;"
    echo ""
    echo "Or for a safer approach, update files individually:"
    echo ""
    
    for file in "${FILES_WITH_OUTDATED[@]}"; do
        # Get the old commit from this file
        OLD_COMMIT=$(grep -o "$GITHUB_PATTERN" "$file" | head -1 | sed 's/.*blob\///')
        echo "   sed -i '' 's|$OLD_COMMIT|$CURRENT_COMMIT|g' $file"
    done
    
    echo ""
    echo "⚠️  Note: After updating, verify that line numbers in links are still correct!"
    echo "   Code may have moved between commits."
    
    # Exit with error code to fail CI if outdated links found
    exit 1
else
    echo ""
    echo -e "${GREEN}✅ All code links are up to date!${NC}"
    exit 0
fi