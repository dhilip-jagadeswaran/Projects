@echo off
title Simplify Stock Analyzer
cd /d "%~dp0"

echo Starting proxy server...
start "Proxy Server" cmd /k "node server/proxy.js"

timeout /t 3 /nobreak >nul

echo Starting Vite dev server...
start "Vite Dev" cmd /k "npx vite --port 5173"

timeout /t 5 /nobreak >nul
start http://localhost:5173

echo.
echo Both servers started.
echo   Proxy:  http://localhost:3001
echo   Vite:   http://localhost:5173
echo.
