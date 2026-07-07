# Windows installer (.exe) üretir — Windows üzerinde (PowerShell) çalışır.
# Gereksinim: node, npm ve makensis (NSIS). NSIS: choco install nsis  -veya-  scoop install nsis
#
# Uygulama uzak Supabase DB kullandığı için installer yalnızca sunucuyu + UI'ı paketler;
# taşınabilir Node.js runtime'ı içerir (hedef makinede Node kurulu olması gerekmez).
#
# Kullanım:  powershell -ExecutionPolicy Bypass -File .\scripts\build-windows-installer.ps1

$ErrorActionPreference = 'Stop'

$Root       = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Definition)
$Backend    = Join-Path $Root 'backend'
$Web        = Join-Path $Root 'web'
$Build      = Join-Path $Root 'build'
$Stage      = Join-Path $Build 'win\app'
$NodeVersion = if ($env:NODE_VERSION) { $env:NODE_VERSION } else { 'v20.18.0' }
$AppVersion  = if ($env:APPVERSION)  { $env:APPVERSION }  else { '0.1.0' }

function Info($m) { Write-Host "▶ $m" -ForegroundColor Blue }
function Ok($m)   { Write-Host "✓ $m" -ForegroundColor Green }

if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js gerekli.' }
if (-not (Get-Command npm  -ErrorAction SilentlyContinue)) { throw 'npm gerekli.' }

# --- 0. Temizlik ---
Remove-Item -Recurse -Force (Join-Path $Build 'win') -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $Stage, (Join-Path $Stage 'runtime') | Out-Null

# --- 1. Web build ---
Info 'Web (React) derleniyor…'
Push-Location $Web; npm install | Out-Null; npm run build; Pop-Location
Copy-Item -Recurse -Force (Join-Path $Web 'dist') (Join-Path $Stage 'public')
Ok 'Web build → public/'

# --- 2. Backend build (+ Windows Prisma engine) ---
Info 'Backend (NestJS) derleniyor + Prisma (windows) üretiliyor…'
Push-Location $Backend
npm install | Out-Null
npx prisma generate | Out-Null
npm run build
Pop-Location
Copy-Item -Recurse -Force (Join-Path $Backend 'dist')   (Join-Path $Stage 'dist')
Copy-Item -Recurse -Force (Join-Path $Backend 'assets') (Join-Path $Stage 'assets')
Copy-Item -Recurse -Force (Join-Path $Backend 'prisma') (Join-Path $Stage 'prisma')
Copy-Item -Force (Join-Path $Backend 'package.json')  (Join-Path $Stage 'package.json')
Copy-Item -Force (Join-Path $Backend '.env.example')  (Join-Path $Stage '.env.example')
Ok 'Backend build → dist/, assets/, prisma/'

# --- 3. node_modules (prod + prisma engine'ler) ---
Info 'node_modules kopyalanıyor ve dev paketleri budanıyor…'
Copy-Item -Recurse -Force (Join-Path $Backend 'node_modules') (Join-Path $Stage 'node_modules')
$nm = Join-Path $Stage 'node_modules'
foreach ($d in @('typescript','@types','@nestjs\cli','@nestjs\schematics','ts-node','prisma','.cache','.bin')) {
  Remove-Item -Recurse -Force (Join-Path $nm $d) -ErrorAction SilentlyContinue
}
# Windows'ta gereksiz Prisma engine'lerini (macOS/linux) temizle, windows kalsın:
Get-ChildItem -Path (Join-Path $nm '.prisma'), (Join-Path $nm '@prisma') -Recurse -File -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -match 'darwin|debian|linux|rhel' } |
  Remove-Item -Force -ErrorAction SilentlyContinue
Ok 'node_modules hazır'

# --- 4. Taşınabilir Windows Node.js ---
Info "Windows için taşınabilir Node.js ($NodeVersion) indiriliyor…"
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest'i hızlandırır
$nodeZip = "node-$NodeVersion-win-x64.zip"
$nodeDir = "node-$NodeVersion-win-x64"
$tmp = Join-Path $env:TEMP ("nodedl_" + [guid]::NewGuid())
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
Invoke-WebRequest -Uri "https://nodejs.org/dist/$NodeVersion/$nodeZip" -OutFile (Join-Path $tmp $nodeZip)
Expand-Archive -Path (Join-Path $tmp $nodeZip) -DestinationPath $tmp -Force
Copy-Item -Force (Join-Path $tmp "$nodeDir\node.exe") (Join-Path $Stage 'runtime\node.exe')
Remove-Item -Recurse -Force $tmp
Ok 'runtime\node.exe hazır'

# --- 5. Launcher'lar (tepsi VBS/PS1 + konsol bat) ---
Copy-Item -Force (Join-Path $Root 'installer\Lojistik-Baslat.bat') (Join-Path $Stage 'Lojistik-Baslat.bat')
Copy-Item -Force (Join-Path $Root 'installer\tray.ps1') (Join-Path $Stage 'tray.ps1')
Copy-Item -Force (Join-Path $Root 'installer\Lojistik-Yonetim.vbs') (Join-Path $Stage 'Lojistik-Yonetim.vbs')

# --- 6. NSIS ile installer derle ---
$makensis = (Get-Command makensis -ErrorAction SilentlyContinue).Source
if (-not $makensis) {
  $candidates = @(
    (Join-Path ${env:ProgramFiles(x86)} 'NSIS\makensis.exe'),
    (Join-Path $env:ProgramFiles 'NSIS\makensis.exe')
  )
  foreach ($p in $candidates) {
    if ($p -and (Test-Path $p)) { $makensis = $p; break }
  }
}
if (-not $makensis) {
  Write-Host ''
  Write-Host '⚠ makensis (NSIS) bulunamadı. Kurulum:  choco install nsis   -veya-   scoop install nsis' -ForegroundColor Yellow
  Write-Host "  Kurduktan sonra bu script'i tekrar çalıştırın; hazırlık tamamlandı." -ForegroundColor Yellow
  Write-Host "  Hazır dosyalar: $Stage"
  exit 0
}

Info 'NSIS installer derleniyor…'
& $makensis "/DAPPVERSION=$AppVersion" "/DSTAGEDIR=$Stage" "/DOUTFILE=$Build\LojistikYonetim-Setup.exe" (Join-Path $Root 'installer\installer.nsi')

Ok "Installer hazır: $Build\LojistikYonetim-Setup.exe"
