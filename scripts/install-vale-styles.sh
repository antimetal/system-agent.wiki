#!/bin/bash

# Install Vale styles for documentation linting
echo "Installing Vale styles..."

# Create styles directory if it doesn't exist
mkdir -p .vale/styles

# Navigate to styles directory
cd .vale/styles

# Clone Microsoft style guide
if [ ! -d "Microsoft" ]; then
    echo "Installing Microsoft style guide..."
    git clone https://github.com/errata-ai/Microsoft.git
fi

# Clone write-good style guide
if [ ! -d "write-good" ]; then
    echo "Installing write-good style guide..."
    git clone https://github.com/errata-ai/write-good.git
fi

echo "Vale styles installation complete!"