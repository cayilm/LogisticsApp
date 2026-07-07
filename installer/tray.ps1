# Lojistik Yonetim — Sistem tepsisi (tray) uygulamasi
# Sunucuyu GIZLI calistirir, sag alt kose tepsisinde bir simge gosterir.
# Simge menusu: "Uygulamayi Ac" (tarayici) ve "Kapat".
# Konsol penceresi gostermez.

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$Url = 'http://localhost:3000'

# --- Ilk kurulum: .env yoksa ornekten olustur ve duzenlet ---
if (-not (Test-Path '.env')) {
  if (Test-Path '.env.example') { Copy-Item '.env.example' '.env' }
  [System.Windows.Forms.MessageBox]::Show(
    "Ilk kurulum: acilan dosyaya Supabase ve Google Maps bilgilerinizi girin, kaydedip kapatin. Ardindan uygulamayi tekrar baslatin.",
    'Lojistik Yonetim', 'OK', 'Information') | Out-Null
  Start-Process notepad '.env'
  return
}

if (-not (Test-Path 'logs')) { New-Item -ItemType Directory 'logs' | Out-Null }

# --- Sunucuyu GIZLI baslat, ciktilari log dosyalarina yaz ---
function Start-Server {
  # Not: -WindowStyle Hidden ile -RedirectStandard* birlikte kullanilamaz.
  # Tum PowerShell host'u zaten gizli oldugundan -NoNewWindow ile pencere gorunmez.
  $script:proc = Start-Process `
    -FilePath (Join-Path $PSScriptRoot 'runtime\node.exe') `
    -ArgumentList 'dist\main.js' `
    -WorkingDirectory $PSScriptRoot `
    -NoNewWindow -PassThru `
    -RedirectStandardOutput 'logs\server.out.log' `
    -RedirectStandardError 'logs\server.err.log'
}
Start-Server

# --- Tepsi simgesi ---
$icon = New-Object System.Windows.Forms.NotifyIcon
try {
  $icon.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon((Join-Path $PSScriptRoot 'runtime\node.exe'))
} catch {
  $icon.Icon = [System.Drawing.SystemIcons]::Application
}
$icon.Text = 'Lojistik Yonetim'
$icon.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip

$miOpen = $menu.Items.Add('Uygulamayi Ac')
$miOpen.add_Click({ Start-Process $Url })

$miRestart = $menu.Items.Add('Yeniden Baslat')
$miRestart.add_Click({
  try { if ($script:proc -and -not $script:proc.HasExited) { $script:proc.Kill() } } catch {}
  Start-Sleep -Milliseconds 500
  Start-Server
  $icon.ShowBalloonTip(2000, 'Lojistik Yonetim', 'Sunucu yeniden baslatildi.', 'Info')
})

$menu.Items.Add('-') | Out-Null

$miQuit = $menu.Items.Add('Kapat')
$miQuit.add_Click({
  try { if ($script:proc -and -not $script:proc.HasExited) { $script:proc.Kill() } } catch {}
  $icon.Visible = $false
  $icon.Dispose()
  [System.Windows.Forms.Application]::Exit()
})

$icon.ContextMenuStrip = $menu
$icon.add_MouseDoubleClick({ Start-Process $Url })

$icon.BalloonTipTitle = 'Lojistik Yonetim'
$icon.BalloonTipText = 'Sunucu calisiyor. Tepsi simgesine sag tiklayarak acabilir/kapatabilirsiniz.'
$icon.ShowBalloonTip(3000)

# --- Tarayiciyi ~5 sn sonra otomatik ac ---
$openTimer = New-Object System.Windows.Forms.Timer
$openTimer.Interval = 5000
$openTimer.add_Tick({ $openTimer.Stop(); Start-Process $Url })
$openTimer.Start()

# --- Sunucu beklenmedik sekilde durursa uyar ---
$watch = New-Object System.Windows.Forms.Timer
$watch.Interval = 4000
$watch.add_Tick({
  if ($script:proc -and $script:proc.HasExited) {
    $watch.Stop()
    $icon.ShowBalloonTip(6000, 'Lojistik Yonetim',
      'Sunucu durdu. logs\server.err.log dosyasini kontrol edin (genelde .env / Supabase baglantisi).', 'Error')
  }
})
$watch.Start()

# Mesaj dongusu — Kapat secilene kadar calisir.
[System.Windows.Forms.Application]::Run()

# Guvenlik: cikista sunucuyu kapat.
try { if ($script:proc -and -not $script:proc.HasExited) { $script:proc.Kill() } } catch {}
