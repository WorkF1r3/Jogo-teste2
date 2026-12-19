$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host 'Restaurando binarios...'
Get-ChildItem -Recurse -Filter '*.b64' | ForEach-Object {
  $out = $_.FullName -replace '\.b64$',''
  $dir = Split-Path $out
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  [IO.File]::WriteAllBytes($out, [Convert]::FromBase64String([IO.File]::ReadAllText($_.FullName)))
}
Write-Host 'Pronto: APKs, modelos, artes e dist completos.'
