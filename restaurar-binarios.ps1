Get-ChildItem -Recurse -Filter *.b64 | ForEach-Object { $out=$_.FullName -replace '\.b64$',''; [IO.File]::WriteAllBytes($out,[Convert]::FromBase64String((Get-Content $_.FullName -Raw))) }
Write-Host 'Pronto: APK, modelos, artes e dist completos. Sem keystore neste repo.'
