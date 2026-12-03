; Lojistik Yönetim — Windows Installer (NSIS)
; macOS'ta makensis ile derlenir: build-windows-installer.sh tarafından çağrılır.

Unicode true

!define APPNAME "Lojistik Yonetim"
!ifndef APPVERSION
  !define APPVERSION "0.1.0"
!endif
!ifndef STAGEDIR
  !define STAGEDIR "..\build\win\app"
!endif
!ifndef OUTFILE
  !define OUTFILE "..\build\LojistikYonetim-Setup.exe"
!endif

Name "${APPNAME} ${APPVERSION}"
OutFile "${OUTFILE}"
InstallDir "$PROGRAMFILES64\${APPNAME}"
InstallDirRegKey HKLM "Software\${APPNAME}" "InstallDir"
RequestExecutionLevel admin
ShowInstDetails show
ShowUninstDetails show

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  ; Tüm uygulama dosyaları (dist, node_modules, runtime\node.exe, public, assets, launcher, .env.example)
  File /r "${STAGEDIR}\*.*"

  ; Ana kısayollar → tepsi (tray) uygulaması, gizli VBS launcher (konsol yok)
  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\Lojistik-Yonetim.vbs" "" "$INSTDIR\runtime\node.exe" 0
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\Lojistik-Yonetim.vbs" "" "$INSTDIR\runtime\node.exe" 0
  ; Sorun giderme kısayolu → konsol penceresi (hataları görmek için)
  CreateShortCut "$SMPROGRAMS\${APPNAME} (Konsol - Sorun Giderme).lnk" "$INSTDIR\Lojistik-Baslat.bat" "" "$INSTDIR\runtime\node.exe" 0

  ; Uygulama .env / logs dosyalarini INSTDIR icine kendisi yazar (tray.ps1, Lojistik-Baslat.bat).
  ; Program Files varsayilan olarak normal kullanicilara yazma izni vermez; bu olmadan
  ; uygulama sessizce (hic pencere acmadan) hemen kapanir. Kurulumda tum kullanicilara
  ; degistirme izni veriyoruz (SID kullanimi: yerellestirilmis "Kullanicilar" adindan bagimsiz calisir).
  ExecWait 'icacls "$INSTDIR" /grant "*S-1-5-32-545:(OI)(CI)M" /T'

  ; Kayıt defteri + Programlar ve Özellikler girişi
  WriteRegStr HKLM "Software\${APPNAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayName" "${APPNAME}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "DisplayVersion" "${APPVERSION}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}" "Publisher" "Lojistik"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${APPNAME} (Konsol - Sorun Giderme).lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPNAME}"
  DeleteRegKey HKLM "Software\${APPNAME}"
  ; .env kullanıcı verisi olabilir; tüm klasörü kaldırıyoruz (isterseniz koruyun)
  RMDir /r "$INSTDIR"
SectionEnd
