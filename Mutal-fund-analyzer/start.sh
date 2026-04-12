#!/bin/bash

# FundLens — start both proxy and Vite dev server
cd "$(dirname "$0")"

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
echo ""
echo "Press Ctrl+C to stop both servers."

wait $PROXY_PID $VITE_PID
