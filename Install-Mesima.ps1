# Mesima installer for Windows.
# Kept ASCII-only on purpose: Windows PowerShell 5.1 reads scripts without a BOM
# as ANSI, and Hebrew text turned into stray quote characters that broke parsing.
$ErrorActionPreference = 'Stop'
function Finish($code) {
    Write-Host ''
    Read-Host 'Press Enter to close'
    exit $code
}
try {
    $source = Join-Path $PSScriptRoot 'desktop/dist/Mesima-win32-x64'
    if (!(Test-Path -LiteralPath $source)) { $source = Join-Path $PSScriptRoot 'Mesima-win32-x64' }
    if (!(Test-Path -LiteralPath (Join-Path $source 'Mesima.exe'))) {
        throw 'Mesima-win32-x64 was not found next to this script. Extract the whole zip first, then run the installer from the extracted folder.'
    }
    $target = Join-Path $env:LOCALAPPDATA 'Programs/Mesima'

    # An older Mesima often keeps running in the tray after its window is closed.
    $running = Get-Process -Name Mesima -ErrorAction SilentlyContinue
    if ($running) {
        Write-Host 'Mesima is still running (maybe hidden in the tray, next to the clock).' -ForegroundColor Yellow
        $answer = Read-Host 'Close it now and continue? Your data is kept. [Y/n]'
        if ($answer -match '^(n|no)$') { throw 'Installation cancelled. Close Mesima from the tray icon (Exit) and run the installer again.' }
        $running | Stop-Process -Force
        Start-Sleep -Seconds 2
    }

    Write-Host "Installing to $target ..."
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    Copy-Item -Path (Join-Path $source '*') -Destination $target -Recurse -Force
    # Files from a downloaded zip carry a "from the internet" mark; clear it so
    # Windows does not ask again every time Mesima starts.
    Get-ChildItem -LiteralPath $target -Recurse -File | Unblock-File -ErrorAction SilentlyContinue

    $shell = New-Object -ComObject WScript.Shell
    $places = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'))
    foreach ($place in $places) {
        $link = $shell.CreateShortcut((Join-Path $place 'Mesima.lnk'))
        $link.TargetPath = Join-Path $target 'Mesima.exe'
        $link.WorkingDirectory = $target
        $link.IconLocation = (Join-Path $target 'Mesima.exe') + ',0'
        $link.Save()
    }
    $version = ''
    try { $version = (Get-Item (Join-Path $target 'Mesima.exe')).VersionInfo.ProductVersion } catch {}
    Write-Host ''
    Write-Host "Mesima $version installed." -ForegroundColor Green
    Write-Host 'Open it from the Mesima shortcut on the desktop or in the Start menu.'
    Write-Host 'If an old Mesima icon is pinned to the taskbar, unpin it and pin the new one.'
    $start = Read-Host 'Start Mesima now? [Y/n]'
    if ($start -notmatch '^(n|no)$') { Start-Process (Join-Path $target 'Mesima.exe') }
    exit 0
} catch {
    Write-Host ''
    Write-Host ('Installation failed: ' + $_.Exception.Message) -ForegroundColor Red
    Finish 1
}
