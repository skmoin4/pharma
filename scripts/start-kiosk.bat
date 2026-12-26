@echo off
rem Morph pharma plant, exhibition kiosk: double-click to run on the stand PC.
rem Needs Node.js and the kiosk export (run "npm run build:kiosk" once, on any machine,
rem and copy the whole folder). Works offline.
cd /d "%~dp0.."
if not exist "out\kiosk\index.html" (
  echo The kiosk export is missing. Run "npm run build:kiosk" first.
  pause
  exit /b 1
)
start "Morph pharma kiosk server" /min node scripts\serve-kiosk.mjs
timeout /t 2 /nobreak >nul
rem Chrome in kiosk mode; Edge if Chrome is not installed.
set "URL=http://127.0.0.1:4174/kiosk/"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --kiosk --no-first-run --disable-pinch --overscroll-history-navigation=0 "%URL%"
) else (
  start "" msedge --kiosk "%URL%" --edge-kiosk-type=fullscreen --no-first-run
)
