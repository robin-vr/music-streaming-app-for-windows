#!/usr/bin/env bash
# Builds the Windows installer from Linux without Wine (needs: makensis).
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
rm -rf dist
npx electron-builder --win dir --x64 -c.win.signAndEditExecutable=false
node scripts/set-exe-icon.mjs
makensis -V2 -DVERSION="$VERSION" build/installer.nsi
(cd dist && rm -f "Sonora-$VERSION-win-x64-portable.zip" && cd win-unpacked && zip -qr9 "../Sonora-$VERSION-win-x64-portable.zip" .)
ls -la dist
