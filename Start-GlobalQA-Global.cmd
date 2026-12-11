@echo off
setlocal
cd /d "%~dp0"
node "%~dp0scripts\run-globalqa.mjs" global %*
if errorlevel 1 (
  echo.
  echo GlobalQA Global Tunnel exited with an error. Check the messages above.
  pause
)
