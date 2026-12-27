# Used by the Modpacks tab (modpacks.js) on Windows: gets a modpack from GitHub and runs its own installer, or removes one.
param([string]$Action, [string]$Target, [string]$Id, [string]$Folder, [string]$Url)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$temp = Join-Path ([IO.Path]::GetTempPath()) ('herdr-office-' + [guid]::NewGuid().ToString('N'))
$code = 0
try {
  if ($Action -eq 'remove') {
    $packs = Join-Path $Target 'mods\office\packs'; $installed = Join-Path $packs $Id
    if (Test-Path -LiteralPath $installed) {
      New-Item -ItemType Directory -Force (Join-Path $Target 'backups') | Out-Null
      Move-Item -LiteralPath $installed -Destination (Join-Path $Target ("backups\$Folder-" + (Get-Date -Format 'yyyy-MM-dd-HHmmss')))
      if (-not (Get-ChildItem -LiteralPath $packs -Force)) { Remove-Item -LiteralPath $packs }
    }
  } else {
    New-Item -ItemType Directory $temp | Out-Null
    $zip = Join-Path $temp 'main.zip'; $to = Join-Path $temp 'modpack'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
    try { Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $zip }
    catch {
      $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
      throw $(if ($status -eq 404) { 'Not found on GitHub. Is the repository public?' } elseif ($status) { "GitHub answered with error $status" } else { "Couldn't reach GitHub" })
    }
    # Only this modpack's folder out of the whole repository.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($zip)
    try {
      foreach ($entry in $archive.Entries) {
        if ($entry.FullName -notmatch "^[^/]+/modpacks/$([regex]::Escape($Folder))/(.*[^/])$") { continue }
        $file = [IO.Path]::GetFullPath((Join-Path $to $Matches[1]))
        if (-not $file.StartsWith([IO.Path]::GetFullPath($to) + '\')) { throw 'The download has a file with a wrong path' }
        New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $file)
      }
    } finally { $archive.Dispose() }
    if (-not (Test-Path -LiteralPath (Join-Path $to 'install.ps1'))) { throw "This modpack isn't on the main branch on GitHub yet" }
    $env:HERDR_APP_HOME = $Target; $global:LASTEXITCODE = 0
    & (Join-Path $to 'install.ps1')
    $code = $LASTEXITCODE
  }
} catch { Write-Host $_.Exception.Message; $code = 1 }
finally { if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue } }
exit $code
