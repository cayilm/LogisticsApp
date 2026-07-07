#!/usr/bin/env bash
#
# Lojistik Yönetim Uygulaması — macOS geliştirme başlatıcı
# Backend (NestJS, :3000) ve Web (Vite, :5173) sunucularını birlikte ayağa kaldırır.
# Durdurmak için Ctrl+C (her iki süreç de kapanır).
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
WEB_DIR="$ROOT_DIR/web"

# Renkli çıktı
c_blue='\033[0;34m'; c_green='\033[0;32m'; c_yellow='\033[0;33m'; c_reset='\033[0m'
info()  { echo -e "${c_blue}▶ $*${c_reset}"; }
ok()    { echo -e "${c_green}✓ $*${c_reset}"; }
warn()  { echo -e "${c_yellow}⚠ $*${c_reset}"; }

# --- Ön kontroller ---
command -v node >/dev/null 2>&1 || { echo "Node.js bulunamadı. Lütfen kurun: https://nodejs.org"; exit 1; }
command -v npm  >/dev/null 2>&1 || { echo "npm bulunamadı."; exit 1; }

if [ ! -f "$BACKEND_DIR/.env" ]; then
  warn "backend/.env yok. Örnekten kopyalayın: cp backend/.env.example backend/.env ve Supabase bilgilerini girin."
  exit 1
fi

# --- Bağımlılıklar ---
if [ ! -d "$BACKEND_DIR/node_modules" ]; then
  info "Backend bağımlılıkları kuruluyor…"
  (cd "$BACKEND_DIR" && npm install)
fi
if [ ! -d "$WEB_DIR/node_modules" ]; then
  info "Web bağımlılıkları kuruluyor…"
  (cd "$WEB_DIR" && npm install)
fi

# --- Eski derleme cache'ini temizle (incremental/deleteOutDir çakışmasını önler) ---
rm -rf "$BACKEND_DIR/dist" "$BACKEND_DIR/tsconfig.tsbuildinfo" 2>/dev/null || true

# --- Prisma client ---
info "Prisma client üretiliyor…"
(cd "$BACKEND_DIR" && npm run prisma:generate >/dev/null)

# --- Eski süreçleri kapat (kalan backend'ler Supabase session'larını tutar) ---
info "Kalan eski sunucu süreçleri kapatılıyor…"
# nest watch ebeveynleri + derlenmiş çocuk süreçler + Vite + portu tutanlar
pkill -f "nest start" 2>/dev/null || true
pkill -f "LogisticsApp/backend/dist/main" 2>/dev/null || true
pkill -f "LogisticsApp/web.*vite" 2>/dev/null || true
lsof -ti tcp:3000 2>/dev/null | xargs kill -9 2>/dev/null || true
lsof -ti tcp:5173 2>/dev/null | xargs kill -9 2>/dev/null || true
sleep 1

# --- Süreçleri başlat ---
PIDS=()
cleanup() {
  echo
  info "Kapatılıyor…"
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  # Alt süreçleri de temizle
  pkill -P $$ 2>/dev/null || true
  wait 2>/dev/null || true
  ok "Durduruldu."
}
trap cleanup INT TERM EXIT

info "Backend başlatılıyor → http://localhost:3000/api/v1"
(cd "$BACKEND_DIR" && npm run start:dev) &
PIDS+=($!)

info "Web başlatılıyor → http://localhost:5173"
(cd "$WEB_DIR" && npm run dev) &
PIDS+=($!)

ok "Her iki sunucu çalışıyor. Durdurmak için Ctrl+C."
echo

# Herhangi biri çıkarsa scripti sonlandır (trap cleanup devreye girer)
wait -n
