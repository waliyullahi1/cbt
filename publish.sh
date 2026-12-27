#!/usr/bin/env bash
set -e
VERSION="$1"
MIN_SHELL="0.1.5"
if [ -z "$VERSION" ]; then
  echo "Example: bash publish.sh 1.0.5"
  exit 1
fi
sed -i "s/const UI_VERSION = \"[^\"]*\"/const UI_VERSION = \"$VERSION\"/" nuxt.config.ts
rm -rf public/ota ota-out
TAURI_ENV_PLATFORM=android npx nuxt generate
hot-update-sign --dist .output/public --version "$VERSION" --min-shell "$MIN_SHELL" \
  --key ~/.keys/hot-update.key \
  --base-url https://www.app.examtips.abanise.com/ota --out ota-out
mkdir -p public/ota
cp ota-out/* public/ota/
git add -A
git commit -m "App update $VERSION"
git push
echo "Done. Wait for Vercel to show Ready."
