#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
echo Restaurando binarios...
find . -name '*.b64' -type f | while read -r f; do
  out="${f%.b64}"
  mkdir -p "$(dirname "$out")"
  base64 -d "$f" > "$out"
done
mkdir -p dist/art dist/models
cp -f public/art/* dist/art/ 2>/dev/null || true
cp -f public/models/* dist/models/ 2>/dev/null || true
echo Pronto: APKs, modelos, artes e dist completos.
