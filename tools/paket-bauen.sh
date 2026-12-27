#!/bin/bash
# Baut dist/ und packt das Testpaket fuer Ronnys PC.
set -e
cd "$(dirname "$0")/.."
npm run build
rm -rf paket/Auralis-Neu-Test
mkdir -p paket/Auralis-Neu-Test
cp -r dist/* paket/Auralis-Neu-Test/
cp ANLEITUNG.txt paket/Auralis-Neu-Test/ 2>/dev/null || true
cat > paket/Auralis-Neu-Test/START.bat <<'BAT'
@echo off
chcp 65001 >nul
title Auralis Neu - Test
echo Auralis Neu startet... Browser oeffnet gleich.
echo Dieses Fenster offen lassen, zum Beenden schliessen.
start "" http://localhost:8734/index.html
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
BAT
cat > paket/Auralis-Neu-Test/EDITOR.bat <<'BAT'
@echo off
chcp 65001 >nul
title Auralis Neu - Editor
echo Editor startet... Browser oeffnet gleich.
echo Dieses Fenster offen lassen, zum Beenden schliessen.
start "" http://localhost:8734/editor.html
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
BAT

cat > paket/Auralis-Neu-Test/server.ps1 <<'PS'
$root = $PSScriptRoot
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:8734/")
$listener.Start()
Write-Host "Auralis Neu laeuft auf http://localhost:8734/ - Fenster offen lassen."
$types = @{".html"="text/html; charset=utf-8";".js"="text/javascript";".css"="text/css";".json"="application/json";".ktx2"="image/ktx2";".wasm"="application/wasm";".png"="image/png";".jpg"="image/jpeg";".svg"="image/svg+xml"}
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
  if ($path -eq "/") { $path = "/index.html" }
  $file = Join-Path $root ($path.TrimStart("/") -replace "/","\")
  if ((Test-Path $file -PathType Leaf) -and $file.StartsWith($root)) {
    $bytes = [IO.File]::ReadAllBytes($file)
    $ext = [IO.Path]::GetExtension($file).ToLower()
    if ($types.ContainsKey($ext)) { $ctx.Response.ContentType = $types[$ext] }
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes,0,$bytes.Length)
  } else { $ctx.Response.StatusCode = 404 }
  $ctx.Response.Close()
}
PS

cd paket && zip -qr ~/workspace/your_files/Auralis-Neu-Test.zip Auralis-Neu-Test && ls -lh ~/workspace/your_files/Auralis-Neu-Test.zip
