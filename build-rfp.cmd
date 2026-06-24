@echo off
REM Run this once after install, and again any time the source code changes.
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install it from https://nodejs.org and try again.
  pause
  exit /b 1
)

if not exist "server\node_modules" goto install
if not exist "client\node_modules" goto install
goto build

:install
echo Installing dependencies...
call npm run install:all
if errorlevel 1 ( echo [ERROR] Dependency install failed. & pause & exit /b 1 )

:build
echo Building production bundle...
call npm run build
if errorlevel 1 ( echo [ERROR] Build failed. & pause & exit /b 1 )
echo.
echo Build complete. You can now launch with run-rfp.cmd (or run-rfp-hidden.vbs).
pause
