#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
echo Restaurando binarios...
mkdir -p "$(dirname 'Ilha-Bermuda-v29-Configuracoes-JogoTeste.apk')" && base64 -d 'Ilha-Bermuda-v29-Configuracoes-JogoTeste.apk.b64' > 'Ilha-Bermuda-v29-Configuracoes-JogoTeste.apk'
mkdir -p "$(dirname 'android/res/mipmap-hdpi/ic_launcher.png')" && base64 -d 'android/res/mipmap-hdpi/ic_launcher.png.b64' > 'android/res/mipmap-hdpi/ic_launcher.png'
mkdir -p "$(dirname 'android/res/mipmap-hdpi/ic_launcher_round.png')" && base64 -d 'android/res/mipmap-hdpi/ic_launcher_round.png.b64' > 'android/res/mipmap-hdpi/ic_launcher_round.png'
mkdir -p "$(dirname 'android/res/mipmap-mdpi/ic_launcher.png')" && base64 -d 'android/res/mipmap-mdpi/ic_launcher.png.b64' > 'android/res/mipmap-mdpi/ic_launcher.png'
mkdir -p "$(dirname 'android/res/mipmap-mdpi/ic_launcher_round.png')" && base64 -d 'android/res/mipmap-mdpi/ic_launcher_round.png.b64' > 'android/res/mipmap-mdpi/ic_launcher_round.png'
mkdir -p "$(dirname 'android/res/mipmap-xhdpi/ic_launcher.png')" && base64 -d 'android/res/mipmap-xhdpi/ic_launcher.png.b64' > 'android/res/mipmap-xhdpi/ic_launcher.png'
mkdir -p "$(dirname 'android/res/mipmap-xhdpi/ic_launcher_round.png')" && base64 -d 'android/res/mipmap-xhdpi/ic_launcher_round.png.b64' > 'android/res/mipmap-xhdpi/ic_launcher_round.png'
mkdir -p "$(dirname 'android/res/mipmap-xxhdpi/ic_launcher.png')" && base64 -d 'android/res/mipmap-xxhdpi/ic_launcher.png.b64' > 'android/res/mipmap-xxhdpi/ic_launcher.png'
mkdir -p "$(dirname 'android/res/mipmap-xxhdpi/ic_launcher_round.png')" && base64 -d 'android/res/mipmap-xxhdpi/ic_launcher_round.png.b64' > 'android/res/mipmap-xxhdpi/ic_launcher_round.png'
mkdir -p "$(dirname 'android/res/mipmap-xxxhdpi/ic_launcher.png')" && base64 -d 'android/res/mipmap-xxxhdpi/ic_launcher.png.b64' > 'android/res/mipmap-xxxhdpi/ic_launcher.png'
mkdir -p "$(dirname 'android/res/mipmap-xxxhdpi/ic_launcher_round.png')" && base64 -d 'android/res/mipmap-xxxhdpi/ic_launcher_round.png.b64' > 'android/res/mipmap-xxxhdpi/ic_launcher_round.png'
mkdir -p "$(dirname 'public/art/loading.jpg')" && base64 -d 'public/art/loading.jpg.b64' > 'public/art/loading.jpg'
mkdir -p "$(dirname 'public/art/lobby.jpg')" && base64 -d 'public/art/lobby.jpg.b64' > 'public/art/lobby.jpg'
mkdir -p "$(dirname 'public/art/login.jpg')" && base64 -d 'public/art/login.jpg.b64' > 'public/art/login.jpg'
mkdir -p "$(dirname 'public/art/weapon-awm.jpg')" && base64 -d 'public/art/weapon-awm.jpg.b64' > 'public/art/weapon-awm.jpg'
mkdir -p "$(dirname 'public/art/weapon-m1887.jpg')" && base64 -d 'public/art/weapon-m1887.jpg.b64' > 'public/art/weapon-m1887.jpg'
mkdir -p "$(dirname 'public/art/weapon-m4a1.jpg')" && base64 -d 'public/art/weapon-m4a1.jpg.b64' > 'public/art/weapon-m4a1.jpg'
mkdir -p "$(dirname 'public/art/weapon-mp40.jpg')" && base64 -d 'public/art/weapon-mp40.jpg.b64' > 'public/art/weapon-mp40.jpg'
mkdir -p "$(dirname 'public/art/weapon-mp5.jpg')" && base64 -d 'public/art/weapon-mp5.jpg.b64' > 'public/art/weapon-mp5.jpg'
mkdir -p "$(dirname 'public/art/weapon-ump.jpg')" && base64 -d 'public/art/weapon-ump.jpg.b64' > 'public/art/weapon-ump.jpg'
mkdir -p "$(dirname 'public/models/atlas.glb')" && base64 -d 'public/models/atlas.glb.b64' > 'public/models/atlas.glb'
mkdir -p "$(dirname 'public/models/aurora.glb')" && base64 -d 'public/models/aurora.glb.b64' > 'public/models/aurora.glb'
mkdir -p dist/art dist/models
cp -f public/art/* dist/art/ 2>/dev/null || true
cp -f public/models/* dist/models/ 2>/dev/null || true
echo Pronto: APK, modelos, artes e dist completos.
