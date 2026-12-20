# Installs or updates the Office layout and mod for Herdr on Windows.
# Run: powershell -ExecutionPolicy Bypass -File install.ps1
$ErrorActionPreference = 'Stop'
$target = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $env:USERPROFILE '.config\herdr-app' }
if (-not (Test-Path -LiteralPath $target)) { Write-Host "Herdr's folder isn't there: $target`nStart Herdr once, then run this again."; exit 1 }

# Keep what was there.
$old = 'mods\office', 'layouts\office.json', 'layouts\office.svg' | Where-Object { Test-Path -LiteralPath (Join-Path $target $_) }
if ($old) {
  $backup = Join-Path $target ('backups\office-' + (Get-Date -Format 'yyyy-MM-dd-HHmmss'))
  foreach ($item in $old) {
    $to = Join-Path $backup $item
    New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
    Copy-Item -LiteralPath (Join-Path $target $item) -Destination $to -Recurse
  }
  Write-Host "Your previous version is in $backup"
}

# The mod goes in before the layout that uses it.
foreach ($folder in 'mods', 'layouts') {
  $from = Join-Path $PSScriptRoot $folder
  foreach ($file in Get-ChildItem -LiteralPath $from -Recurse -File) {
    $to = Join-Path (Join-Path $target $folder) $file.FullName.Substring($from.Length + 1)
    New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $to -Force
  }
}

# Claude usage already connected here: update its script too.
$meter = Join-Path $target 'data\office\usage\meter.ps1'
if (Test-Path -LiteralPath $meter) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'mods\office\usage\meter.ps1') -Destination $meter -Force }

Write-Host "Installed in $target`nIn Herdr, press Ctrl+Shift+L until the Office layout shows. The gear in the office bar has the settings."