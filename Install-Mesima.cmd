@echo off
rem Double-click this file to install Mesima. It runs Install-Mesima.ps1 even when
rem PowerShell scripts are blocked by the execution policy, and keeps the window open.
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Mesima.ps1"
if errorlevel 1 pause
