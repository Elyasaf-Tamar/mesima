# Update Mesima: keeps the Mesima work folder tidy and installs the newest version.
# Put this file (and "Update Mesima.cmd") in the Mesima folder and double-click the .cmd.
# What it does, every time:
#   1. Finds the newest Mesima-x.y.z-Windows.zip here or in "Claude outputs" and,
#      if it is newer than the one in "Installer", unpacks it into "Installer".
#   2. Moves old version folders, zips and shortcuts into "_old (safe to delete)".
#      Nothing is deleted. Your data is not in this folder (it is in %APPDATA%\Mesima).
#   3. Runs Installer\Install-Mesima.ps1, which installs and starts Mesima.
# ASCII-only with a BOM on purpose (Windows PowerShell 5.1 misreads UTF-8 without BOM).
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$inst = Join-Path $root 'Installer'
$old = Join-Path $root '_old (safe to delete)'
function Pause-End($code) { Write-Host ''; Read-Host 'Press Enter to close'; exit $code }
function Version-Of([string]$text) { $m = [regex]::Match($text, "const BUILD = '(\d+)\.(\d+)\.(\d+)"); if ($m.Success) { return [version]("{0}.{1}.{2}" -f $m.Groups[1].Value, $m.Groups[2].Value, $m.Groups[3].Value) } return $null }
function Installer-Version {
    $asar = Join-Path $inst 'Mesima-win32-x64\resources\app.asar'
    if (!(Test-Path -LiteralPath $asar)) { return $null }
    return Version-Of ([IO.File]::ReadAllText($asar, [Text.Encoding]::GetEncoding(28591)))
}
function Move-Old($item) {
    New-Item -ItemType Directory -Path $old -Force | Out-Null
    $dest = Join-Path $old $item.Name
    if (Test-Path -LiteralPath $dest) { $dest = Join-Path $old ("{0} ({1})" -f $item.Name, (Get-Date -Format 'yyyyMMdd-HHmmss')) }
    Move-Item -LiteralPath $item.FullName -Destination $dest
    Write-Host ("  moved: " + $item.Name)
}
try {
    Write-Host 'Mesima updater' -ForegroundColor Cyan
    # Stop a running Mesima first so its files can be moved and replaced.
    $running = Get-Process -Name Mesima -ErrorAction SilentlyContinue
    if ($running) {
        Write-Host 'Mesima is running (maybe hidden in the tray next to the clock).' -ForegroundColor Yellow
        $a = Read-Host 'Close it now and continue? Your data is kept. [Y/n]'
        if ($a -match '^(n|no)$') { throw 'Cancelled. Close Mesima from the tray icon (Exit) and try again.' }
        $running | Stop-Process -Force; Start-Sleep -Seconds 2
    }

    # 1. The installer folder: adopt an already unpacked package the first time.
    if (!(Test-Path -LiteralPath (Join-Path $inst 'Mesima-win32-x64\Mesima.exe'))) {
        $unpacked = Get-ChildItem -LiteralPath $root -Directory -Filter 'Mesima-*-Windows' | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'Mesima-win32-x64\Mesima.exe') } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($unpacked) { Rename-Item -LiteralPath $unpacked.FullName -NewName 'Installer'; Write-Host ("Using " + $unpacked.Name + " as the installer.") }
    }
    $have = Installer-Version

    # Newest zip next to this script or in "Claude outputs".
    $zips = @()
    foreach ($place in @($root, (Join-Path $root 'Claude outputs'))) {
        if (Test-Path -LiteralPath $place) { $zips += Get-ChildItem -LiteralPath $place -File -Filter 'Mesima-*-Windows.zip' }
    }
    $best = $null; $bestV = $null
    foreach ($z in $zips) {
        $m = [regex]::Match($z.Name, '^Mesima-(\d+)\.(\d+)\.(\d+)-Windows\.zip$')
        if ($m.Success) { $v = [version]("{0}.{1}.{2}" -f $m.Groups[1].Value, $m.Groups[2].Value, $m.Groups[3].Value); if (!$bestV -or $v -gt $bestV) { $best = $z; $bestV = $v } }
    }
    if ($best -and (!$have -or $bestV -gt $have)) {
        Write-Host ("Unpacking " + $best.Name + " ...")
        Unblock-File -LiteralPath $best.FullName -ErrorAction SilentlyContinue
        $tmp = Join-Path $root '_unpacking'
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
        Expand-Archive -LiteralPath $best.FullName -DestinationPath $tmp
        $pkg = Get-ChildItem -LiteralPath $tmp -Recurse -Directory -Filter 'Mesima-win32-x64' | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'Mesima.exe') } | Select-Object -First 1
        if (!$pkg) { throw ($best.Name + ' does not contain Mesima-win32-x64.') }
        if (Test-Path -LiteralPath $inst) { Move-Old (Get-Item -LiteralPath $inst) }
        Move-Item -LiteralPath $pkg.Parent.FullName -Destination $inst
        if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
        $have = Installer-Version
    }
    if (!(Test-Path -LiteralPath (Join-Path $inst 'Install-Mesima.ps1'))) { throw 'No installer found. Put a Mesima-x.y.z-Windows.zip in this folder and run again.' }

    # 2. Tidy up: everything from older versions goes to "_old (safe to delete)".
    Write-Host 'Tidying the folder ...'
    $patterns = @('App Version *', 'Mesima-*-Windows', 'Mesima-*-Windows.zip', 'Mesima-win32-x64', 'Mesima.lnk', 'Install-Mesima.ps1', 'Install-Mesima.cmd', 'CHANGELOG-*-HE.md', 'README-*-HE.md')
    foreach ($p in $patterns) { Get-ChildItem -LiteralPath $root -Filter $p -Force | ForEach-Object { Move-Old $_ } }
    $outputs = Join-Path $root 'Claude outputs'
    if (Test-Path -LiteralPath $outputs) { Get-ChildItem -LiteralPath $outputs -File -Filter 'Mesima-*-Windows.zip' | ForEach-Object { Move-Old $_ } }

    # 3. Install.
    Write-Host ("Installing Mesima " + $have + " ...")
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $inst 'Install-Mesima.ps1')
    exit $LASTEXITCODE
} catch {
    Write-Host ''
    Write-Host ('Update failed: ' + $_.Exception.Message) -ForegroundColor Red
    Pause-End 1
}
