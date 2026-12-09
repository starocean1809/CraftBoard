# CraftBoard local server: serves the built app (the "app" folder next to this script)
# at http://localhost:5178/ and opens it in the default browser. Nothing leaves this computer.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 [-Port 5178] [-NoBrowser] [-Root <folder>]
param(
  [int]$Port = 5178,
  [switch]$NoBrowser,
  [string]$Root = (Join-Path $PSScriptRoot 'app')
)
$ErrorActionPreference = 'Stop'
$Root = [IO.Path]::GetFullPath($Root).TrimEnd('\')
if (-not (Test-Path (Join-Path $Root 'index.html'))) { throw "No index.html in $Root. Build the app first (cd app; npm run build)." }

$types = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'
  '.jpg' = 'image/jpeg'; '.ico' = 'image/x-icon'; '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.txt' = 'text/plain; charset=utf-8'
  '.md' = 'text/plain; charset=utf-8'; '.webmanifest' = 'application/manifest+json'; '.wasm' = 'application/wasm'
}

# Your drawings and saved workflows live in the browser's storage for this exact address,
# so the port stays the same every time. Only if it is taken do we try the next ones.
$preferred = $Port
$listener = $null
foreach ($p in @($Port) + (($Port + 1)..($Port + 20))) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$p/")
  try { $l.Start(); $listener = $l; $Port = $p; break } catch { $l.Close() }
}
if (-not $listener) { throw "Could not find a free port between $preferred and $($preferred + 20)." }

$url = "http://localhost:$Port/"
Write-Host "CraftBoard is running at $url"
if ($Port -ne $preferred) {
  Write-Host "Note: port $preferred was busy, so this is a different address than usual." -ForegroundColor Yellow
  Write-Host "Workflows saved at http://localhost:$preferred/ will show again once that port is free." -ForegroundColor Yellow
}
Write-Host "Press Ctrl+C or close this window to stop."
if (-not $NoBrowser) { Start-Process $url }

try {
  while ($listener.IsListening) {
    $task = $listener.GetContextAsync()
    while (-not $task.AsyncWaitHandle.WaitOne(500)) { }   # wake up twice a second so Ctrl+C works
    $ctx = $task.GetAwaiter().GetResult()
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/').Replace('/', '\')
      if ($rel -eq '') { $rel = 'index.html' }
      $full = [IO.Path]::GetFullPath((Join-Path $Root $rel))
      if ($full.StartsWith($Root + '\', [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $full -PathType Leaf)) {
        $ext = [IO.Path]::GetExtension($full).ToLowerInvariant()
        $res.ContentType = $(if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' })
        $res.Headers['Cache-Control'] = $(if ($ext -eq '.html') { 'no-cache' } else { 'max-age=31536000, immutable' })
        $res.Headers['X-Content-Type-Options'] = 'nosniff'
        $bytes = [IO.File]::ReadAllBytes($full)
        $res.ContentLength64 = $bytes.Length
        if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
      } else {
        $res.StatusCode = 404
      }
    } catch {
      try { $res.StatusCode = 500 } catch { }
    } finally {
      try { $res.Close() } catch { }
    }
  }
} finally {
  $listener.Close()
}
