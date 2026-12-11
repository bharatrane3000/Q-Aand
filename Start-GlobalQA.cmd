@echo off
setlocal
cd /d "%~dp0"
node "%~dp0scripts\run-globalqa.mjs" %*
if errorlevel 1 (
  echo.
  echo GlobalQA exited with an error. Check the messages above.
  pause
)
