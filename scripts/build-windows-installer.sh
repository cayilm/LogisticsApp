#!/usr/bin/env bash
#
# Windows installer (.exe) üretir — macOS/Linux üzerinde çalışır.
# Gereksinim: node, npm, curl, unzip ve makensis (brew install makensis).
#
# Uygulama uzak Supabase DB kullandığı için installer yalnızca sunucuyu + UI'ı paketler;
# taşınabilir Node.js runtime'ı içerir (hedef makinede Node kurulu olması gerekmez).
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND="$ROOT/backend"
WEB="$ROOT/web"
BUILD="$ROOT/build"
STAGE="$BUILD/win/app"
NODE_VERSION="${NODE_VERSION:-v20.18.0}"          # Windows'a gömülecek Node LTS
APPVERSION="${APPVERSION:-0.1.0}"

c() { printf '\033[0;34m▶ %s\033[0m\n' "$*"; }
ok() { printf '\033[0;32m✓ %s\033[0m\n' "$*"; }

command -v curl >/dev/null || { echo "curl gerekli"; exit 1; }
command -v unzip >/dev/null || { echo "unzip gerekli"; exit 1; }

# --- 0. Temizlik ---
rm -rf "$BUILD/win"
mkdir -p "$STAGE" "$STAGE/runtime"

# --- 1. Web build ---
c "Web (React) derleniyor…"
(cd "$WEB" && npm install >/dev/null 2>&1 && npm run build)
cp -R "$WEB/dist" "$STAGE/public"
ok "Web build → public/"

# --- 2. Backend build (+ Windows Prisma engine) ---
c "Backend (NestJS) derleniyor + Prisma (windows) üretiliyor…"
(cd "$BACKEND" && npm install >/dev/null 2>&1 && npx prisma generate >/dev/null && npm run build)
cp -R "$BACKEND/dist" "$STAGE/dist"
cp -R "$BACKEND/assets" "$STAGE/assets"
cp -R "$BACKEND/prisma" "$STAGE/prisma"
cp "$BACKEND/package.json" "$STAGE/package.json"
cp "$BACKEND/.env.example" "$STAGE/.env.example"
ok "Backend build → dist/, assets/, prisma/"

# --- 3. node_modules (prod + prisma engine'ler) ---
c "node_modules kopyalanıyor ve dev paketleri budanıyor…"
cp -R "$BACKEND/node_modules" "$STAGE/node_modules"
# Yalnızca derlemede gereken (runtime'da gereksiz) ağır dev paketlerini kaldır:
for d in typescript @types @nestjs/cli @nestjs/schematics ts-node prisma .cache .bin; do
  rm -rf "$STAGE/node_modules/$d"
done
# Windows'ta gereksiz Prisma engine'lerini (macOS/linux) temizle, windows kalsın:
find "$STAGE/node_modules/.prisma" "$STAGE/node_modules/@prisma" \
  -type f \( -name '*darwin*' -o -name '*debian*' -o -name '*linux*' -o -name '*rhel*' \) \
  -delete 2>/dev/null || true
ok "node_modules hazır"

# --- 4. Taşınabilir Windows Node.js ---
c "Windows için taşınabilir Node.js ($NODE_VERSION) indiriliyor…"
NODE_ZIP="node-${NODE_VERSION}-win-x64.zip"
NODE_DIR="node-${NODE_VERSION}-win-x64"
TMP="$(mktemp -d)"
curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/${NODE_ZIP}" -o "$TMP/$NODE_ZIP"
unzip -q "$TMP/$NODE_ZIP" -d "$TMP"
cp "$TMP/$NODE_DIR/node.exe" "$STAGE/runtime/node.exe"
rm -rf "$TMP"
ok "runtime/node.exe hazır"

# --- 5. Launcher'lar (tepsi VBS/PS1 + konsol bat) ---
cp "$ROOT/installer/Lojistik-Baslat.bat" "$STAGE/Lojistik-Baslat.bat"
cp "$ROOT/installer/tray.ps1" "$STAGE/tray.ps1"
cp "$ROOT/installer/Lojistik-Yonetim.vbs" "$STAGE/Lojistik-Yonetim.vbs"

# --- 6. NSIS ile installer derle ---
if ! command -v makensis >/dev/null; then
  echo
  echo "⚠ makensis bulunamadı. Kurulum:  brew install makensis"
  echo "  Kurduktan sonra bu script'i tekrar çalıştırın; hazırlık tamamlandı."
  echo "  Hazır dosyalar: $STAGE"
  exit 0
fi

c "NSIS installer derleniyor…"
makensis -DAPPVERSION="$APPVERSION" \
  -DSTAGEDIR="$STAGE" \
  -DOUTFILE="$BUILD/LojistikYonetim-Setup.exe" \
  "$ROOT/installer/installer.nsi"

ok "Installer hazır: $BUILD/LojistikYonetim-Setup.exe"
