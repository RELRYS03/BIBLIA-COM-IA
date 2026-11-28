#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_SDK_ROOT:=${ANDROID_HOME:-}}"
: "${ANDROID_SDK_ROOT:?Defina ANDROID_SDK_ROOT para o SDK Android}"
source_dir=app/src/main
build_dir="$PWD/build"
tools="$ANDROID_SDK_ROOT/build-tools/35.0.0"
platform="$ANDROID_SDK_ROOT/platforms/android-35/android.jar"
output="${1:-$build_dir/bible-chat-reconstrucao.apk}"
mkdir -p "$build_dir/classes" "$build_dir/dex" "$(dirname "$output")"
find "$build_dir/classes" "$build_dir/dex" -type f -delete
asset_dir="$source_dir/assets"
if [[ -n "${BIBLECHAT_SERVICE_URL:-}" ]]; then
    if [[ ! "$BIBLECHAT_SERVICE_URL" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?$ ]]; then
        printf 'BIBLECHAT_SERVICE_URL deve ser uma origem HTTPS sem caminho.\n' >&2
        exit 1
    fi
    asset_dir="$build_dir/assets"
    mkdir -p "$asset_dir"
    cp -r "$source_dir/assets/." "$asset_dir/"
    printf "globalThis.BibleDefaultServer = '%s';\n" "$BIBLECHAT_SERVICE_URL" > "$asset_dir/server-default.js"
fi
"$tools/aapt2" compile --dir "$source_dir/res" -o "$build_dir/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest "$source_dir/AndroidManifest.xml" \
    -A "$asset_dir" -o "$build_dir/resources.apk" "$build_dir/resources.zip"
mapfile -d '' sources < <(find "$source_dir/java" -name '*.java' -print0)
compiler=(javac)
if [[ -n "${ECJ_JAR:-}" ]]; then compiler=(java -jar "$ECJ_JAR" -proc:none); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -classpath "$platform" \
    -d "$build_dir/classes" "${sources[@]}"
mapfile -d '' classes < <(find "$build_dir/classes" -name '*.class' -print0)
"$tools/d8" --lib "$platform" --min-api 32 --output "$build_dir/dex" "${classes[@]}"
cp "$build_dir/resources.apk" "$build_dir/unsigned.apk"
(cd "$build_dir/dex" && zip -q "$build_dir/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$build_dir/unsigned.apk" "$build_dir/aligned.apk"
keystore="${BIBLECHAT_KEYSTORE:-$build_dir/development.p12}"
if [[ ! -f "$keystore" ]]; then
    keytool -genkeypair -storetype PKCS12 -keystore "$keystore" -storepass android \
        -keypass android -alias androiddebugkey -dname 'CN=Bible Chat Development' \
        -keyalg RSA -keysize 2048 -validity 10000
fi
"$tools/apksigner" sign --ks "$keystore" --ks-key-alias androiddebugkey \
    --ks-pass pass:android --key-pass pass:android --out "$output" "$build_dir/aligned.apk"
"$tools/apksigner" verify "$output"
printf 'APK: %s\n' "$(realpath "$output")"
