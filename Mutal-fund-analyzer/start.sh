#!/bin/bash

# FundLens — start both proxy and Vite dev server
# Usage:
#   ./start.sh           → default (Gemini AI)
#   ./start.sh copilot   → use GitHub Copilot CLI as AI backend
#   ./start.sh gemini    → explicit Gemini AI
cd "$(dirname "$0")"

# Parse AI provider argument
AI_PROVIDER="${1:-copilot}"
AI_PROVIDER=$(echo "$AI_PROVIDER" | tr '[:upper:]' '[:lower:]')

if [[ "$AI_PROVIDER" != "gemini" && "$AI_PROVIDER" != "copilot" ]]; then
  echo "❌ Unknown AI provider: $AI_PROVIDER"
  echo "   Usage: ./start.sh [gemini|copilot]"
  exit 1
fi

export AI_PROVIDER

# Kill any stale processes holding our ports
echo "Clearing ports 3002 and 5174..."
fuser -k 3002/tcp 2>/dev/null || true
fuser -k 5174/tcp 2>/dev/null || true
sleep 1

trap cleanup INT TERM EXIT

function cleanup() {
    echo ""
    echo "Stopping servers..."
    if [ -n "$PROXY_PID" ]; then
        kill $PROXY_PID 2>/dev/null || true
    fi
    if [ -n "$VITE_PID" ]; then
        kill $VITE_PID 2>/dev/null || true
    fi
    exit
}

echo "Starting FundLens proxy server..."
echo "  AI Provider: $AI_PROVIDER"
# Load environment variables from .env
if [ -f .env ]; then
  set -a
  source .env
  set +a
  echo "  Loaded .env"
fi

# Validate Copilot CLI is available if selected
if [[ "$AI_PROVIDER" == "copilot" ]]; then
  if ! command -v copilot &> /dev/null; then
    echo "❌ Copilot CLI not found. Install it first: https://docs.github.com/copilot/how-tos/copilot-cli"
    exit 1
  fi
  echo "  ✅ Copilot CLI found: $(which copilot)"
fi

node server/proxy.js &
PROXY_PID=$!

sleep 2

echo "Starting Vite dev server..."
npx vite --port 5174 &
VITE_PID=$!

sleep 3

if command -v xdg-open > /dev/null; then
  xdg-open http://localhost:5174
elif command -v open > /dev/null; then
  open http://localhost:5174
fi

echo ""
echo "Both servers started."
echo "  Proxy:  http://localhost:3002"
echo "  Vite:   http://localhost:5174"
echo "  AI:     $AI_PROVIDER"
echo ""
echo "Press Ctrl+C to stop both servers."

wait $PROXY_PID $VITE_PID
