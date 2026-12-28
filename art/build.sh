#!/bin/sh
# Rebuilds the pixel art. Usage: PXL=/path/to/pxl.js sh art/build.sh
set -e
cd "$(dirname "$0")"
for f in icons santa scene; do node "$PXL" build "$f.px.js" --out out --no-preview; done
cp out/icons.png out/icons.json ../src/art/px/
cp out/scenes/yard.png ../src/art/px/
for s in santa_a santa_b santa_c santa_bend present present_open lid cabin pine xtree gift gift2 lantern bobber box rowboat runner sub stall santa_bust trader snowcap c_base c_frost c_pirate c_mage c_diver c_street; do cp "out/sprites/$s.png" ../src/art/px/; done
