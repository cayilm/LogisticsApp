@echo off
title Lojistik Yonetim
chcp 65001 >nul
cd /d "%~dp0"

rem İlk çalıştırmada .env yoksa örnekten oluştur ve düzenlemesi için aç.
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo.
  echo === ILK KURULUM ===
  echo Lutfen acilan dosyaya Supabase ve Google Maps bilgilerinizi girin,
  echo kaydedip kapatin. Ardindan uygulamayi tekrar baslatin.
  echo.
  notepad ".env"
  pause
  exit /b
)

rem Sunucuyu kendi penceresinde baslat.
start "Lojistik Sunucu" "%~dp0runtime\node.exe" "%~dp0dist\main.js"

rem Sunucunun ayaga kalkmasi icin kisa bekleme, sonra tarayiciyi ac.
timeout /t 4 /nobreak >nul
start "" "http://localhost:3000"
exit /b
