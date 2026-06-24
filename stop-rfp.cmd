@echo off
REM Stops the RFP server running on port 4000 (use this with run-rfp-hidden.vbs).
setlocal
set "FOUND="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":4000" ^| findstr "LISTENING"') do (
  echo Stopping process %%P on port 4000...
  taskkill /PID %%P /F >nul 2>nul
  set "FOUND=1"
)
if not defined FOUND echo No server was running on port 4000.
echo Done.
