#!/bin/bash

# Change to the directory of the script
cd "$(dirname "$0")"

# trap ctrl-c and call cleanup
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

echo "Starting proxy server..."
node server/proxy.js &
PROXY_PID=$!

sleep 3

echo "Starting Vite dev server..."
npx vite --port 5173 &
VITE_PID=$!

sleep 5

if command -v xdg-open > /dev/null; then
  xdg-open http://localhost:5173
elif command -v open > /dev/null; then
  open http://localhost:5173
fi

echo ""
echo "Both servers started."
echo "  Proxy:  http://localhost:3001"
echo "  Vite:   http://localhost:5173"
echo ""
echo "Press Ctrl+C to stop both servers."

# Wait for child processes
wait $PROXY_PID $VITE_PID
