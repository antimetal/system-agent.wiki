#!/usr/bin/env sh

# Husky installation script for System Agent Wiki
# Run this after cloning the repository to enable git hooks

echo "🔧 Setting up git hooks for System Agent Wiki..."

# Check if we're in a git repository
if [ ! -d .git ]; then
  echo "❌ Error: Not a git repository"
  echo "   Run this script from the root of the system-agent-wiki repository"
  exit 1
fi

# Install husky if not already installed
if [ ! -d node_modules/husky ]; then
  echo "📦 Installing husky..."
  npm install --save-dev husky
fi

# Enable git hooks
echo "🎣 Enabling git hooks..."
npx husky install

# Make sure pre-commit hook is executable
chmod +x .husky/pre-commit

echo ""
echo "✅ Git hooks installed successfully!"
echo ""
echo "The following checks will run on every commit:"
echo "  • Detection of .md extensions in wiki links"
echo "  • Warning for historical references"
echo "  • Markdownlint validation"
echo ""
echo "To bypass hooks (not recommended): git commit --no-verify"
echo ""
