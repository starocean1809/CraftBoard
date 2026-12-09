# Builds CraftBoard.bat: one double-clickable file holding the launcher, the local server and the built app.
# Usage (from the repository root, after "cd app; npm install; npm run build"):
#   powershell -NoProfile -ExecutionPolicy Bypass -File launcher\build-launcher.ps1
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = Split-Path $here
$dist = Join-Path $root 'app\dist'
if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw 'app\dist is missing. Run "npm install" and "npm run build" in the app folder first.' }

# Stage: serve.ps1 + app\ (the built site)
$stage = Join-Path $env:TEMP ('craftboard-build-' + [guid]::NewGuid())
New-Item -ItemType Directory $stage | Out-Null
Copy-Item (Join-Path $here 'serve.ps1') $stage
Copy-Item $dist (Join-Path $stage 'app') -Recurse
Copy-Item (Join-Path $root 'LICENSE') $stage
Copy-Item (Join-Path $root 'THIRD_PARTY_NOTICES.md') $stage

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = "$stage.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, [IO.Compression.CompressionLevel]::Optimal, $false)
$payload = [IO.File]::ReadAllBytes($zip)
Remove-Item $stage -Recurse -Force; Remove-Item $zip -Force

$sha = [BitConverter]::ToString([Security.Cryptography.SHA1]::Create().ComputeHash($payload)).Replace('-', '').Substring(0, 8).ToLower()
$ver = (Get-Date -Format 'yyyy.MM.dd') + '-' + $sha
$head = [IO.File]::ReadAllText((Join-Path $here 'launcher_header.bat')).Replace('__VERSION__', $ver)
if ($head.Contains('::CRAFTBOARD_PAYLOAD::')) { throw 'Header must not contain the payload marker.' }
$head = ($head -replace "`r`n", "`n") -replace "`n", "`r`n"
$b64 = [Convert]::ToBase64String($payload, [Base64FormattingOptions]::InsertLineBreaks)
$text = $head + "::CRAFTBOARD_PAYLOAD::`r`n" + $b64

# Self-check: decode exactly the way the launcher does
$m = '::CRAFTBOARD' + '_PAYLOAD::'
$back = [Convert]::FromBase64String($text.Substring($text.LastIndexOf($m, [StringComparison]::Ordinal) + $m.Length))
if ([Convert]::ToBase64String($back) -ne [Convert]::ToBase64String($payload)) { throw 'Self-check failed.' }

$dest = Join-Path $root 'CraftBoard.bat'
[IO.File]::WriteAllText($dest, $text, [Text.Encoding]::ASCII)
Write-Host ("Built {0}  version {1}  {2:N1} MB" -f $dest, $ver, ((Get-Item $dest).Length / 1MB))
