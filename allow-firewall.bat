@echo off
chcp 65001 >nul
title Allow Port 3210
echo Adding Windows Firewall rule for TCP 3210...
netsh advfirewall firewall delete rule name="Local-RP Mobile Tavern (3210)" >nul 2>&1
netsh advfirewall firewall add rule name="Local-RP Mobile Tavern (3210)" dir=in action=allow protocol=TCP localport=3210
if errorlevel 1 (
  echo Failed. Please right-click and Run as Administrator.
) else (
  echo Success! TCP 3210 is allowed.
)
pause
