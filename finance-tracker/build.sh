#!/bin/bash
# FinTrack — Build Script
# Syncs the dashboard HTML to public/ (the production-served directory)
# Run this whenever you edit fintrack_smart_financial_dashboard.html

set -e
cd "$(dirname "$0")"

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║  💰  FinTrack — Build                    ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# 1. Sync HTML to public/
echo "  📄 Syncing dashboard HTML to public/..."
mkdir -p public
cp fintrack_smart_financial_dashboard.html public/index.html
echo "  ✅ public/index.html updated"

# 2. Ensure data directory exists
echo "  📂 Ensuring data/ directory exists..."
mkdir -p data
echo "  ✅ data/ ready"

# 3. Check Node.js deps
echo "  📦 Checking dependencies..."
if [ ! -d "node_modules" ]; then
  echo "  Installing npm packages..."
  npm install --legacy-peer-deps
  echo "  ✅ Dependencies installed"
else
  echo "  ✅ node_modules present"
fi

# 4. Validate Copilot CLI
echo ""
echo "  🤖 Checking GitHub Copilot CLI..."
if command -v copilot &>/dev/null; then
  echo "  ✅ Copilot CLI found: $(which copilot)"
else
  echo "  ⚠️  Copilot CLI not found."
  echo "     AI categorization will use fallback mode."
  echo "     To enable: install GitHub Copilot CLI and run: copilot login"
fi

echo ""
echo "  ✅ Build complete!"
echo "  Run ./start.sh to launch the app."
echo ""
