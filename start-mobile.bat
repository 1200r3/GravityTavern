@echo off
chcp 65001 >nul
title Local-RP Nightlight Tavern
cd /d "%~dp0"
set "GT_CONSOLE_LAUNCH=1"
set "NODE_EXE=node"
where node >nul 2>&1
if errorlevel 1 if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
echo Starting Nightlight Tavern (Local Desktop App + Mobile QR)...
"%NODE_EXE%" "start-desktop.mjs"
if errorlevel 1 (
  echo.
  echo Server exited with an error. Press any key to close.
  pause >nul
)
