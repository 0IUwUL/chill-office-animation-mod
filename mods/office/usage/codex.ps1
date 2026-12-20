# The Windows half of codex.js: prints "found" if Codex is here, then the last limit lines of its
# newest sessions. Only reads.
param([string]$Dir)
$ErrorActionPreference = 'Stop'
if (-not $Dir) { $Dir = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' } }
if (-not (Test-Path -LiteralPath $Dir -PathType Container)) { exit 0 }
'found'
$sessions = Join-Path $Dir 'sessions'
if (-not (Test-Path -LiteralPath $sessions)) { exit 0 }
$files = Get-ChildItem -LiteralPath $sessions -Recurse -File -Filter 'rollout-*.jsonl' |
  Where-Object { $_.LastWriteTime -gt (Get-Date).AddDays(-8) } | Sort-Object LastWriteTime -Descending | Select-Object -First 8
foreach ($file in $files) {
  # Codex may be writing to it right now.
  $stream = New-Object IO.FileStream $file.FullName, 'Open', 'Read', 'ReadWrite, Delete'
  try {
    if ($stream.Length -gt 2000000) { [void]$stream.Seek(-2000000, 'End') }
    $text = (New-Object IO.StreamReader $stream).ReadToEnd()
  } finally { $stream.Dispose() }
  $text -split "`n" | Where-Object { $_.Contains('"type":"token_count"') -and $_.Contains('"rate_limits":{') } | Select-Object -Last 20
}