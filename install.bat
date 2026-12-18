@echo off
chcp 65001 >nul
title GravityTavern One-Click Setup
cd /d "%~dp0"
set "NODE_EXE=node"
where node >nul 2>&1
if errorlevel 1 if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
"%NODE_EXE%" --version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js 18+ not found. Please install Node.js LTS from https://nodejs.org/ first.
  pause >nul
  exit /b 1
)
"%NODE_EXE%" "scripts\setup.mjs" %*
if errorlevel 1 (
  echo.
  echo Setup finished with an error. Press any key to close.
  pause >nul
)
