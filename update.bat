@echo off
chcp 65001 >nul
title GravityTavern Safe Updater
cd /d "%~dp0"
set "NODE_EXE=node"
where node >nul 2>&1
if errorlevel 1 if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
echo Starting GravityTavern Safe Updater (preserving all personal saves)...
"%NODE_EXE%" "scripts\update.mjs" %*
if errorlevel 1 (
  echo.
  echo Update paused or failed. Press any key to close.
  pause >nul
)
