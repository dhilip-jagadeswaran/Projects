#!/bin/bash
# FinTrack — Start Script
# Runs the single Express server that serves both the API and the frontend
# Usage:
#   ./start.sh        → start normally
#   ./start.sh --port 8080  → use a custom port

set -e
cd "$(dirname "$0")"

PORT="${FINTRACK_PORT:-3005}"

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║  💰  FinTrack — Personal Finance Tracker ║"
echo "╚══════════════════════════════════════════╝"
echo ""

# Always sync HTML before starting
mkdir -p public data
cp fintrack_smart_financial_dashboard.html public/index.html

# Kill any stale process on the port
fuser -k ${PORT}/tcp 2>/dev/null && echo "  🔄 Cleared port ${PORT}" || true
sleep 1

# Validate Copilot CLI
if command -v copilot &>/dev/null; then
  echo "  ✅ Copilot CLI: $(which copilot)"
else
  echo "  ⚠️  Copilot CLI not found — AI will use fallback categories"
fi

trap cleanup INT TERM EXIT
function cleanup() {
  echo ""
  echo "  Stopping FinTrack..."
  [ -n "$SERVER_PID" ] && kill $SERVER_PID 2>/dev/null || true
  exit 0
}

# Start the server
PORT=${PORT} node server/index.js &
SERVER_PID=$!

# Wait for server to be ready
sleep 2
if ! kill -0 $SERVER_PID 2>/dev/null; then
  echo "  ❌ Server failed to start. Check logs above."
  exit 1
fi

# Get local network IP for mobile access
LOCAL_IP=$(hostname -I 2>/dev/null | awk '{print $1}')

echo ""
echo "  ┌─────────────────────────────────────────┐"
echo "  │  🌐  Desktop:  http://localhost:${PORT}    │"
echo "  │  📱  Mobile:   http://${LOCAL_IP}:${PORT}  │"
echo "  └─────────────────────────────────────────┘"
echo ""
echo "  Press Ctrl+C to stop."
echo ""

# Open in browser (Linux)
if command -v xdg-open &>/dev/null; then
  xdg-open "http://localhost:${PORT}" 2>/dev/null &
fi

wait $SERVER_PID
