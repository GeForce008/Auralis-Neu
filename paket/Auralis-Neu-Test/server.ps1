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
