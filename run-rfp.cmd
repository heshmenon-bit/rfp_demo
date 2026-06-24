@echo off
REM Production launcher: ONE process, ONE URL (http://localhost:4000). Keep this window open.
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "NODE_ENV=production"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install it from https://nodejs.org and try again.
  pause
  exit /b 1
)

REM First run (or after a code change with no build yet): install + build automatically.
if not exist "server\node_modules" call npm run install:all
if not exist "client\node_modules" call npm run install:all
if not exist "server\dist\index.js" (
  echo Building for the first time...
  call npm run build
  if errorlevel 1 ( echo [ERROR] Build failed. & pause & exit /b 1 )
)
if not exist "client\dist\index.html" (
  echo Building client...
  call npm run build
  if errorlevel 1 ( echo [ERROR] Build failed. & pause & exit /b 1 )
)

echo.
echo ============================================================
echo   UOB RFP Evaluation  -  open http://localhost:4000
echo   (Close this window or press Ctrl+C to stop.)
echo ============================================================
echo.
start "" "http://localhost:4000"
node server\dist\index.js
pause
