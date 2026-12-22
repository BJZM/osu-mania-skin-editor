@echo off
cd /d "%~dp0..\.."
title osu-mania-skin-editor Dev Server (with Dev Inspector)

echo Checking port 8765 for existing server...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8765 " ^| findstr "LISTENING"') do (
  echo Stopping old process PID %%a on port 8765...
  taskkill /PID %%a /F >nul 2>&1
)

echo.
echo Starting local server on http://127.0.0.1:8765 ...
echo Hold Alt and click any element to copy its source path.
echo Press Alt+Shift+I to toggle Inspect Mode (Esc to exit).
echo Press Ctrl+C to stop the server.
echo.

start "" /b cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:8765"
node tools/static-server.cjs

if errorlevel 1 (
  echo.
  echo Server exited with an error.
  pause
)
