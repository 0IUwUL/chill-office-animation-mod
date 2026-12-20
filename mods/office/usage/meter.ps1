# Claude usage for the Herdr office (Windows). The same job as meter.sh: keep the two plan limits
# from Claude Code's statusline input in a small file per session, then run the person's own
# statusline, if they had one, with the same input.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding $false
$memory = New-Object System.IO.MemoryStream
[Console]::OpenStandardInput().CopyTo($memory)
$bytes = $memory.ToArray()

try {
  $data = $utf8.GetString($bytes).TrimStart([char]0xFEFF) | ConvertFrom-Json
  $numbers = foreach ($window in 'five_hour', 'seven_day') {
    foreach ($name in 'used_percentage', 'resets_at') {
      $value = $data.rate_limits.$window.$name
      if ($null -eq $value) { '-' } else { ([double]$value).ToString('0.####', [Globalization.CultureInfo]::InvariantCulture) }
    }
  }
  $now = $numbers -join ' '
  if ($data.session_id -match '^[A-Za-z0-9_-]+$' -and $now -ne '- - - -') {
    $file = Join-Path $here "$($data.session_id).txt"
    $was = ''
    if ([IO.File]::Exists($file)) { $was = ([IO.File]::ReadAllText($file).Trim() -split ' ', 2)[1] }
    # An idle session repeats old numbers: only a change counts as news.
    if ($was -ne $now) {
      $line = "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $now`n"
      $new = "$file.$PID"
      [IO.File]::WriteAllText($new, $line, $utf8)
      Move-Item -LiteralPath $new -Destination $file -Force
    }
  }
} catch { }

# Claude Code runs statuslines in Git Bash when it's installed, else in PowerShell.
try {
  $start = New-Object System.Diagnostics.ProcessStartInfo
  if ($env:MSYSTEM -and (Test-Path -LiteralPath "$here\then.sh")) {
    $start.FileName = (Get-Command bash.exe).Source
    $start.Arguments = "`"$($here.Replace('\', '/'))/then.sh`""
  } elseif (Test-Path -LiteralPath "$here\then.ps1") {
    $start.FileName = 'powershell.exe'
    $start.Arguments = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$here\then.ps1`""
  } else { exit 0 }
  $start.UseShellExecute = $false
  $start.RedirectStandardInput = $true
  # In a UTF-8 console .NET would put a byte order mark before the input, which breaks JSON.
  if ([Console]::InputEncoding.GetPreamble().Length) { [Console]::InputEncoding = $utf8 }
  $own = [System.Diagnostics.Process]::Start($start)
  try { $own.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length); $own.StandardInput.Close() } catch { }
  $own.WaitForExit()
  exit $own.ExitCode
} catch { exit 0 }
