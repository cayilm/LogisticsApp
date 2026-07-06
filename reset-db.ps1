# Lojistik Yönetim Uygulaması — Veritabanını sıfırlama scripti (PowerShell)
# Tüm tabloları düşürür, migration'ları yeniden uygular ve seed çalıştırır.
# Bu işlem GERİ ALINAMAZ: veritabanındaki tüm veriler (tüm entity kayıtları) silinir.
#
# Kullanım:  powershell -ExecutionPolicy Bypass -File .\reset-db.ps1

$ErrorActionPreference = 'Stop'

$Root       = Split-Path -Parent $MyInvocation.MyCommand.Definition
$BackendDir = Join-Path $Root 'backend'

function Info($m) { Write-Host "▶ $m" -ForegroundColor Blue }
function Ok($m)   { Write-Host "✓ $m" -ForegroundColor Green }
function Warn($m) { Write-Host "⚠ $m" -ForegroundColor Yellow }

if (-not (Test-Path (Join-Path $BackendDir '.env'))) {
  Warn 'backend\.env yok. DATABASE_URL / DIRECT_URL tanımlı olmalı.'
  exit 1
}

Warn 'Bu işlem veritabanındaki TÜM VERİLERİ SİLECEK ve migration''ları yeniden uygulayacak.'
$confirm = Read-Host "Devam etmek için 'evet' yazın"
if ($confirm -ne 'evet') {
  Info 'İptal edildi.'
  exit 0
}

Info 'Veritabanı sıfırlanıyor (prisma migrate reset)…'
Push-Location $BackendDir
try {
  npx prisma migrate reset --skip-seed --force
  if ($LASTEXITCODE -ne 0) { throw "prisma migrate reset başarısız oldu (exit $LASTEXITCODE)" }

  Info 'Seed verisi yükleniyor…'
  npm run seed
  if ($LASTEXITCODE -ne 0) { throw "seed başarısız oldu (exit $LASTEXITCODE)" }
}
finally {
  Pop-Location
}

Ok 'Veritabanı sıfırlandı ve yeniden seed edildi.'
