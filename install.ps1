# Installs or updates the Office layout and mod for Herdr on Windows.
# Run: powershell -ExecutionPolicy Bypass -File install.ps1
# Modpacks are packages of their own, in modpacks\. This never adds one, but updates one that is installed already.
[CmdletBinding()] param()
$ErrorActionPreference = 'Stop'
$target = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $env:USERPROFILE '.config\herdr-app' }
if (-not (Test-Path -LiteralPath $target)) { Write-Host "Herdr's folder isn't there: $target`nStart Herdr once, then run this again."; exit 1 }

$modpack = Join-Path $PSScriptRoot 'modpacks\uma-musume'
$offered = Test-Path -LiteralPath $modpack
# Up to version 1.6 the Uma Musume characters were part of the office itself, in umas.
$had = (Test-Path -LiteralPath (Join-Path $target 'mods\office\packs\uma')) -or (Test-Path -LiteralPath (Join-Path $target 'mods\office\umas'))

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

function Copy-Files($from, $into) {
  foreach ($file in Get-ChildItem -LiteralPath $from -Recurse -File) {
    $to = Join-Path $into $file.FullName.Substring($from.Length + 1)
    New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $to -Force
  }
}

# The mod goes in before the layout that uses it.
Copy-Files (Join-Path $PSScriptRoot 'mods') (Join-Path $target 'mods')
if ($had -and $offered) { & (Join-Path $modpack 'install.ps1') -WithOffice }
foreach ($item in 'cast.js', 'uma.js', 'umas') {
  $gone = Join-Path $target "mods\office\$item"
  if (Test-Path -LiteralPath $gone) { Remove-Item -LiteralPath $gone -Recurse -Force }
}
Copy-Files (Join-Path $PSScriptRoot 'layouts') (Join-Path $target 'layouts')

# Claude usage already connected here: update its script too.
$meter = Join-Path $target 'data\office\usage\meter.ps1'
if (Test-Path -LiteralPath $meter) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'mods\office\usage\meter.ps1') -Destination $meter -Force }

Write-Host "Installed in $target"
if ($had -and -not $offered) { Write-Host "The Uma Musume modpack was not updated: it isn't in this folder. Get it and run its own installer." }
elseif (-not $had -and $offered) { Write-Host 'Optional, not installed: the Uma Musume modpack. See modpacks\uma-musume.' }
Write-Host 'In Herdr, press Ctrl+Shift+L until the Office layout shows. The gear in the office bar has the settings.'
