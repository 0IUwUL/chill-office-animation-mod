# Installs, updates or removes the Uma Musume modpack for the Office mod, on Windows.
# Run: powershell -ExecutionPolicy Bypass -File install.ps1            to install or update
#      powershell -ExecutionPolicy Bypass -File install.ps1 -Remove    to remove it; the office stays
[CmdletBinding()] param(
  [switch]$Remove,
  [switch]$WithOffice # the office's installer updates it along, and has made the backup
)
$ErrorActionPreference = 'Stop'
$target = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $env:USERPROFILE '.config\herdr-app' }
$office = Join-Path $target 'mods\office'
$packs = Join-Path $office 'packs'
$installed = Join-Path $packs 'uma'
$pack = Join-Path $PSScriptRoot 'pack'

if ($Remove -and -not (Test-Path -LiteralPath $installed)) { Write-Host "The Uma Musume modpack isn't installed. Nothing to remove."; exit 0 }
if (-not $Remove) {
  if (-not (Test-Path -LiteralPath (Join-Path $office 'pack.js'))) {
    Write-Host "This modpack needs the Office mod (1.7 or newer), and it isn't in $target`nInstall the office first: https://github.com/0IUwUL/chill-office-animation-mod"
    exit 1
  }
  function Read-Version($file) { [version](Get-Content -LiteralPath $file -Raw | ConvertFrom-Json).version }
  $has = Read-Version (Join-Path $office 'version.json'); $needs = Read-Version (Join-Path $PSScriptRoot 'version.json')
  if ($has -lt $needs) { Write-Host "This modpack is made for version $needs of the office, and yours is $has. Update the office first."; exit 1 }
}

$backup = Join-Path $target ('backups\uma-musume-' + (Get-Date -Format 'yyyy-MM-dd-HHmmss'))
if ($Remove) {
  New-Item -ItemType Directory -Force (Split-Path $backup) | Out-Null
  Move-Item -LiteralPath $installed -Destination $backup
  if (-not (Get-ChildItem -LiteralPath $packs -Force)) { Remove-Item -LiteralPath $packs }
  Write-Host "The Uma Musume modpack is removed and kept in $backup`nThe office goes on without it."
  exit 0
}

# Herdr reloads the office at every change in its folder, so the files are made ready beside it and moved in as one.
$new = Join-Path $target ".uma-musume-new-$PID"; $old = $null
try {
  New-Item -ItemType Directory -Force $new, $packs | Out-Null
  Copy-Item -Path (Join-Path $pack '*') -Destination $new -Recurse
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'version.json') -Destination $new
  if (Test-Path -LiteralPath $installed) {
    $aside = if ($WithOffice) { Join-Path $target ".uma-musume-old-$PID" } else { $backup }
    New-Item -ItemType Directory -Force (Split-Path $aside) | Out-Null
    Move-Item -LiteralPath $installed -Destination $aside
    $old = $aside
  }
  try { Move-Item -LiteralPath $new -Destination $installed }
  catch {
    if ($old) { Move-Item -LiteralPath $old -Destination $installed }
    Write-Host "The modpack's folder couldn't be put in place. Nothing changed."
    exit 1
  }
} finally { if (Test-Path -LiteralPath $new) { Remove-Item -LiteralPath $new -Recurse -Force } }
if ($old -and $WithOffice) { Remove-Item -LiteralPath $old -Recurse -Force }
elseif ($old) { Write-Host "Your previous version is in $old" }
Write-Host 'The Uma Musume modpack is installed.'
if (-not $WithOffice) { Write-Host 'Pick who works there in Herdr: the gear in the office bar > Office > Characters.' }