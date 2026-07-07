@echo off
title Lojistik Yonetim - Sunucu
chcp 65001 >nul
cd /d "%~dp0"

rem --- Ilk calistirmada .env yoksa ornekten olustur ve duzenlemesi icin ac ---
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo.
  echo === ILK KURULUM ===
  echo Acilan dosyaya Supabase ve Google Maps bilgilerinizi girin, kaydedip kapatin.
  echo Ardindan uygulamayi tekrar baslatin.
  echo.
  notepad ".env"
  pause
  exit /b
)

rem --- Tarayiciyi ~5 sn sonra ayri islemle ac (sunucu BU pencerede calisir) ---
start "" /min cmd /c "ping -n 6 127.0.0.1 >nul & start http://localhost:3000"

echo ============================================
echo   Lojistik Yonetim sunucusu baslatiliyor...
echo   Bu pencere ACIK kalmalidir (sunucu burada calisir).
echo   Kapatmak icin bu pencereyi kapatin.
echo ============================================
echo.

rem --- Sunucuyu on planda calistir; ciktilari hem ekrana hem log dosyasina yaz ---
if not exist "logs" mkdir "logs"
"runtime\node.exe" "dist\main.js"

echo.
echo *** SUNUCU DURDU ***
echo Yukaridaki hata mesajini kontrol edin. Sik sebepler:
echo   - .env icindeki DATABASE_URL / Supabase bilgileri hatali
echo   - Internet baglantisi yok (Supabase'e erisilemiyor)
echo   - Supabase projesi duraklatilmis (Resume edin)
echo.
pause
