#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
find . -name '*.b64' -type f | while read -r f; do out="${f%.b64}"; mkdir -p "$(dirname "$out")"; base64 -d "$f" > "$out"; done
echo Pronto: APK, modelos, artes e dist completos. Sem keystore neste repo.
