#!/usr/bin/env bash
# Gera o APK debug da Ilha Bermuda sem Gradle: aapt2 + javac + d8 + zipalign + apksigner.
# Requer: JDK 21, Android SDK (platforms/android-35, build-tools/35.0.0) e o build web (dist/).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}"
JAVA_HOME="${JAVA_HOME:-$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")}"
BT="$SDK/build-tools/35.0.0"
export PATH="$JAVA_HOME/bin:$PATH"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
OUT_APK="${1:-$ROOT/android/Ilha-Bermuda-Parte1-Lobby.apk}"
WORK="$ROOT/android/.build"
rm -rf "$WORK"
mkdir -p "$WORK/assets/public" "$WORK/classes" "$WORK/gen"

echo "== build web =="
npm run build
cp -r dist/. "$WORK/assets/public/"

echo "== recursos (aapt2) =="
"$BT/aapt2" compile --dir android/res -o "$WORK/res.zip"
"$BT/aapt2" link -o "$WORK/unsigned.apk" -I "$ANDROID_JAR" \
  --manifest android/AndroidManifest.xml -A "$WORK/assets" \
  --java "$WORK/gen" "$WORK/res.zip"

echo "== java + dex =="
find android/src "$WORK/gen" -name "*.java" > "$WORK/sources.txt"
"$JAVA_HOME/bin/javac" -source 17 -target 17 -cp "$ANDROID_JAR" -d "$WORK/classes" @"$WORK/sources.txt"
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$WORK" $(find "$WORK/classes" -name "*.class")

echo "== empacotar, alinhar e assinar (debug) =="
cd "$WORK"
cp unsigned.apk with-dex.apk
zip -q with-dex.apk classes.dex
"$BT/zipalign" -f 4 with-dex.apk aligned.apk
KEYSTORE="$ROOT/android/debug.keystore"
if [ ! -f "$KEYSTORE" ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Ilha Bermuda Debug,O=Erick Studios,C=BR" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android \
  --out "$OUT_APK" aligned.apk
"$BT/apksigner" verify "$OUT_APK"
echo "APK pronto: $OUT_APK"
"$BT/aapt" dump badging "$OUT_APK" | head -5
