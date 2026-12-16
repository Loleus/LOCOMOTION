#!/bin/bash
# Rebuild the game and place the production bundle at the repo root,
# so the repo can be served statically from its top level (e.g. GitHub Pages).
set -e
cd "$(dirname "$0")/../game"
npm run build
cd ..
rm -rf assets icons gfx
cp -r game/dist/index.html game/dist/build.json game/dist/sw.js game/dist/manifest.webmanifest game/dist/assets game/dist/icons game/dist/gfx game/dist/fonts .
echo "Root build updated: index.html, build.json, assets/, icons/, gfx/, fonts/, sw.js, manifest.webmanifest"
