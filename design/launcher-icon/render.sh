#!/bin/zsh
# Mengubah tiap SVG di folder ini menjadi PNG 1024 px dan .icns (ikon macOS).
# Pemakaian: ./render.sh [folder hasil]   (default: ./hasil). Butuh Google Chrome.
set -euo pipefail
cd "$(dirname "$0")"
SRC="$PWD"; OUT="${1:-$PWD/hasil}"; mkdir -p "$OUT"; OUT="${OUT:A}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
for svg in "$SRC"/[0-9]*.svg; do
  n="${svg:t:r}"
  { print -r -- '<!doctype html><body style="margin:0;background:transparent">'; cat "$svg"; } >"$TMP/$n.html"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --default-background-color=00000000 \
    --window-size=1024,1024 --screenshot="$OUT/$n.png" "file://$TMP/$n.html" 2>/dev/null
  set="$TMP/$n.iconset"; mkdir -p "$set"
  # Ukuran 16 dan 32 px sengaja tidak disertakan: macOS 27 mengurung versi kecil itu di kotak abu-abu,
  # sedangkan bila tidak ada, macOS mengecilkan sendiri dari gambar besar tanpa kotak.
  for px in 128 256 512; do
    sips -z $px $px "$OUT/$n.png" --out "$set/icon_${px}x${px}.png" >/dev/null
    sips -z $((px*2)) $((px*2)) "$OUT/$n.png" --out "$set/icon_${px}x${px}@2x.png" >/dev/null
  done
  iconutil -c icns "$set" -o "$OUT/$n.icns"
  echo "$OUT/$n.png"
done
