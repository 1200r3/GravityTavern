param(
  [switch]$InstallAgy,
  [switch]$NoLaunch
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "[!] 未检测到 Node.js 18+，请先安装 Node.js LTS (https://nodejs.org/)。" -ForegroundColor Red
  exit 1
}

$argsList = @("scripts/setup.mjs")
if ($InstallAgy) { $argsList += "--install-agy" }
if ($NoLaunch) { $argsList += "--no-launch" }
& node @argsList
