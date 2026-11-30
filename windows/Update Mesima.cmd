@echo off
rem Double-click to update Mesima. Runs Update-Mesima.ps1 even when scripts are blocked.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Update-Mesima.ps1"
if errorlevel 1 pause
