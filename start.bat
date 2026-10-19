@echo off
echo =======================================================
echo Starting Awwcam Development Server
echo =======================================================
echo.
echo Stopping any existing node servers to free up ports...
taskkill /f /im node.exe >nul 2>&1
echo.
echo Starting Vite on port 5174...
npm run dev -- --port 5174 --strictPort --open
