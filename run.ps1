# Lojistik Yönetim Uygulaması — Windows geliştirme başlatıcı (PowerShell)
# Backend (NestJS, :3000) ve Web (Vite, :5173) sunucularını birlikte ayağa kaldırır.
# Durdurmak için Ctrl+C (her iki süreç de kapanır).
#
# Kullanım:  powershell -ExecutionPolicy Bypass -File .\run.ps1

$ErrorActionPreference = 'Stop'

$Root       = Split-Path -Parent $MyInvocation.MyCommand.Definition
$BackendDir = Join-Path $Root 'backend'
$WebDir     = Join-Path $Root 'web'

function Info($m) { Write-Host "▶ $m" -ForegroundColor Blue }
function Ok($m)   { Write-Host "✓ $m" -ForegroundColor Green }
function Warn($m) { Write-Host "⚠ $m" -ForegroundColor Yellow }

# --- Ön kontroller ---
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js bulunamadı. Lütfen kurun: https://nodejs.org'; exit 1
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
  Write-Host 'npm bulunamadı.'; exit 1
}
if (-not (Test-Path (Join-Path $BackendDir '.env'))) {
  Warn 'backend\.env yok. Örnekten kopyalayın: copy backend\.env.example backend\.env ve Supabase bilgilerini girin.'
  exit 1
}

# --- Bağımlılıklar ---
if (-not (Test-Path (Join-Path $BackendDir 'node_modules'))) {
  Info 'Backend bağımlılıkları kuruluyor…'
  Push-Location $BackendDir; npm install; Pop-Location
}
if (-not (Test-Path (Join-Path $WebDir 'node_modules'))) {
  Info 'Web bağımlılıkları kuruluyor…'
  Push-Location $WebDir; npm install; Pop-Location
}

# --- Eski derleme cache'ini temizle (incremental/deleteOutDir çakışmasını önler) ---
Remove-Item -Recurse -Force (Join-Path $BackendDir 'dist') -ErrorAction SilentlyContinue
Remove-Item -Force (Join-Path $BackendDir 'tsconfig.tsbuildinfo') -ErrorAction SilentlyContinue

# --- Prisma client ---
Info 'Prisma client üretiliyor…'
Push-Location $BackendDir; npm run prisma:generate | Out-Null; Pop-Location

# --- Eski süreçleri kapat (kalan backend'ler Supabase session'larını tutar) ---
Info 'Kalan eski sunucu süreçleri kapatılıyor…'
# nest watch / vite süreçlerini komut satırına göre kapat
Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -match 'nest start' -or $_.CommandLine -match 'LogisticsApp\\backend\\dist\\main' -or $_.CommandLine -match 'vite' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
foreach ($port in 3000, 5173) {
  try {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
      Select-Object -ExpandProperty OwningProcess -Unique |
      ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
  } catch { }
}
Start-Sleep -Seconds 1

# --- Süreçleri başlat ---
$procs = @()
Info 'Backend başlatılıyor → http://localhost:3000/api/v1'
$procs += Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','start:dev' -WorkingDirectory $BackendDir -NoNewWindow -PassThru

Info 'Web başlatılıyor → http://localhost:5173'
$procs += Start-Process -FilePath 'npm.cmd' -ArgumentList 'run','dev' -WorkingDirectory $WebDir -NoNewWindow -PassThru

Ok 'Her iki sunucu çalışıyor. Durdurmak için Ctrl+C.'
Write-Host ''

# Temizlik: Ctrl+C veya çıkışta her iki süreci (ve alt süreçlerini) kapat
function Stop-All {
  Info 'Kapatılıyor…'
  foreach ($p in $procs) {
    if ($p -and -not $p.HasExited) {
      # Süreç ağacını kapat (npm alt node süreçleri dahil)
      taskkill /PID $p.Id /T /F 2>$null | Out-Null
    }
  }
  Ok 'Durduruldu.'
}

try {
  # Süreçlerden biri çıkana kadar bekle
  while ($true) {
    Start-Sleep -Milliseconds 500
    if ($procs | Where-Object { $_.HasExited }) { break }
  }
}
finally {
  Stop-All
}
