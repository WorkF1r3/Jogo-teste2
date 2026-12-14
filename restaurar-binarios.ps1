$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "Restaurando binarios..."
Get-ChildItem -Recurse -Filter *.b64 -File | ForEach-Object {
  $out = $_.FullName.Substring(0, $_.FullName.Length - 4)
  $dir = Split-Path $out -Parent
  if ($dir) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  [IO.File]::WriteAllBytes($out, [Convert]::FromBase64String((Get-Content $_.FullName -Raw)))
}
New-Item -ItemType Directory -Force -Path dist/art, dist/models | Out-Null
Copy-Item public/art/* dist/art/ -Force -ErrorAction SilentlyContinue
Copy-Item public/models/* dist/models/ -Force -ErrorAction SilentlyContinue
Write-Host "Pronto: APKs, modelos, artes e dist completos."
