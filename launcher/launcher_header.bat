@echo off
setlocal
title CraftBoard
rem ---------------------------------------------------------------------------
rem  CraftBoard - a hand-drawn style whiteboard that runs on this computer.
rem  Just double-click this file. Nothing else to download or install.
rem  First run: unpacks itself (a few seconds) into %LOCALAPPDATA%\CraftBoard.
rem  Every run: starts CraftBoard and opens it in your browser.
rem  Keep this window open while you use CraftBoard. Close it to stop.
rem ---------------------------------------------------------------------------
set "CB_VER=__VERSION__"
set "CB_SELF=%~f0"
set "CB_HOME=%LOCALAPPDATA%\CraftBoard\%CB_VER%"

if not exist "%CB_HOME%\ready.txt" (
  echo Setting up CraftBoard for the first time. This takes a few seconds...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $h=$env:CB_HOME; $t=[IO.File]::ReadAllText($env:CB_SELF); $m='::CRAFTBOARD'+'_PAYLOAD::'; $i=$t.LastIndexOf($m,[StringComparison]::Ordinal); if ($i -lt 0) { throw 'This copy of CraftBoard is incomplete. Please download it again.' }; $b=[Convert]::FromBase64String($t.Substring($i+$m.Length)); $t=$null; $z=Join-Path $env:TEMP ('craftboard-'+[guid]::NewGuid().ToString()+'.zip'); [IO.File]::WriteAllBytes($z,$b); $b=$null; if (Test-Path $h) { Remove-Item $h -Recurse -Force }; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($z,$h); Remove-Item $z -Force; Get-ChildItem (Split-Path $h) -Directory | Where-Object { $_.FullName -ne $h } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue; Set-Content -Path (Join-Path $h 'ready.txt') -Value 'ok'"
)

if not exist "%CB_HOME%\ready.txt" (
  echo.
  echo CraftBoard could not set itself up. Please send a screenshot of this window.
  pause
  exit /b 1
)

echo Starting CraftBoard. Your browser opens in a moment.
echo Keep this window open while you use CraftBoard. Close it to stop.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%CB_HOME%\serve.ps1" %*
echo.
pause
exit /b

