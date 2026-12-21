@echo off
setlocal
cd /d "%~dp0.."
echo GravityTavern - Chat Completions API - Node.js 18+
echo Prompts and story context go to your provider. API charges may apply.
set "GT_ENGINE=api"
set "GT_API_URL="
set "GT_API_MODEL="
set "GT_API_KEY="
set /p "GT_API_URL=Full HTTPS URL ending in /chat/completions: "
set /p "GT_API_MODEL=Model ID: "
powershell.exe -NoProfile -Command "$s = Read-Host 'API key (hidden)' -AsSecureString; $env:GT_API_KEY = [System.Net.NetworkCredential]::new('', $s).Password; node start-desktop.mjs; exit $LASTEXITCODE"
if errorlevel 1 pause
