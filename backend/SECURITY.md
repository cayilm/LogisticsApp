# Güvenlik Notları

## Bağımlılık Denetimi (npm audit)

Denetim sürekli çalıştırılır: `npm run audit` (`npm audit --omit=dev`).

### Mevcut durum
- Başlangıçta 22 açık vardı; NestJS yığını **v11**'e yükseltilerek (Express 5 + yamalı `qs`) ve `multer` **2.x**'e sabitlenerek **3**'e düşürüldü.
- Kalan 3 "high" açık tek bir upstream kaynaktan gelir: **Multer DoS** advisory'leri
  (GHSA-72gw-mp4g-v24j, GHSA-3p4h-7m6x-2hcm). Bu advisory `1.0.0 - 2.1.1` aralığının
  tamamını kapsar; **henüz yamalı sürüm yayınlanmamıştır**. `npm audit fix --force`
  önerisi `@nestjs/core`'u v7'ye düşürür — kabul edilemez (çok daha fazla ve ciddi açık).

### Uygulanan azaltıcı önlemler (mitigation)
- Yükleme boyutu `FilesService` içinde **15 MB** ile sınırlandırılmıştır.
- Dosya alan sayısı controller seviyesinde sınırlıdır (`FilesInterceptor('files', 10)`).
- MIME türü beyaz listeyle doğrulanır (yalnızca image/* ve application/pdf).
- Multer 2.x güncellemeleri izlenmeli; yamalı sürüm çıkınca yükseltilmelidir.

## Sır Yönetimi
- Google Maps API anahtarı yalnızca backend'de (`GOOGLE_MAPS_SERVER_API_KEY`) tutulur,
  `/maps/*` proxy üzerinden kullanılır; istemciye asla gönderilmez.
- Supabase servis anahtarı ve DB bağlantısı `.env` içindedir; `.gitignore` ile repo dışıdır.
- CI'da `npm audit` ve Dependabot etkinleştirilmelidir.
