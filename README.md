# Lojistik / Dağıtım Yönetim Uygulaması

Dağıtım/lojistik operasyonlarının (ürün, müşteri, sipariş, kurye, sevkiyat) yönetildiği,
harita ve PDF entegrasyonlu bir web uygulaması. Teknik plan:
`~/.claude/plans/rol-sen-k-demli-reactive-nest.md`.

## Yapı
- `backend/` — NestJS 11 + Prisma + PostgreSQL (Supabase) REST API
- `web/` — React 18 + Vite **masaüstü-öncelikli** admin paneli (yan panelli, tablo/modal tabanlı; dar ekranda uyumlu)
- (`mobile/` — kurye React Native uygulaması, MVP2)

## Hızlı Başlangıç (önerilen)
Kök dizinden tek komutla backend (:3000) + web (:5173) birlikte:

```bash
# macOS / Linux
./run.sh

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

Script: bağımlılıkları kurar, eski derleme cache'ini temizler, Prisma client üretir,
iki sunucuyu başlatır ve Ctrl+C ile ikisini de kapatır.

> İlk çalıştırmadan önce `backend/.env`'i doldurun (aşağı bkz.) ve bir kez migration çalıştırın.

## Manuel Kurulum

### Backend
```bash
cd backend
cp .env.example .env      # Supabase + Google Maps değerlerini doldurun
npm install
npm run prisma:generate
npm run prisma:migrate     # DB'ye şemayı uygular
npm run seed               # (opsiyonel) örnek veri
npm run start:dev
```
API: `http://localhost:3000/api/v1`

### Web
```bash
cd web
cp .env.example .env
npm install
npm run dev
```
Uygulama: `http://localhost:5173` (Vite, `/api` isteklerini backend'e proxy'ler)

## Yapılandırma (önemli)

### 1. Veritabanı bağlantısı — Supabase Pooler kullanın
Doğrudan bağlantı (`db.<ref>.supabase.co:5432`) **IPv6-only** olduğundan çoğu ağda
`P1001` verir. Uzun ömürlü NestJS sunucusu için **session mode pooler (port 5432)**
kullanın (transaction mode/6543 prepared-statement çakışması yaratır):

```
DATABASE_URL="postgresql://postgres.[REF]:[ŞİFRE]@aws-0-[BÖLGE].pooler.supabase.com:5432/postgres?connection_limit=3"
DIRECT_URL="postgresql://postgres.[REF]:[ŞİFRE]@aws-0-[BÖLGE].pooler.supabase.com:5432/postgres"
```

> `connection_limit=3` **önemlidir**: Supabase session pooler toplam 15 client ile sınırlıdır;
> Prisma varsayılanı bunu aşıp `EMAXCONNSESSION max clients reached` hatası verebilir. Düşük
> tutmak, dashboard'un çok sayıda paralel istatistik sorgusunda bile güvenli kalmasını sağlar.

### 2. Supabase Storage bucket'ları — panelden oluşturun
Dosya yüklemenin çalışması için iki bucket gereklidir (Storage → New bucket, Private):
- **`invoices`** — fatura PDF'leri
- **`delivery-notes`** — irsaliye fotoğrafları

(İsteğe bağlı olarak `SUPABASE_STORAGE_BUCKET_INVOICES` / `..._DELIVERY_NOTES` ile isim değiştirilebilir.)

### 3. Google Maps anahtarı — yalnızca backend'de
`GOOGLE_MAPS_SERVER_API_KEY` sunucuda tutulur, `/api/v1/maps/*` proxy'sinden kullanılır;
istemciye asla gömülmez.

## Güvenlik
Bağımlılık denetimi için bkz. `backend/SECURITY.md` (`npm run audit`). Kalan açıklar
upstream Multer advisory'sinden gelir; azaltıcı önlemler dokümante edilmiştir.

## Modüller ve Özellikler

- **Genel Özet (Dashboard)** — özet kartları, **ciro (göz ile gizle/göster)**, iade/eksik
  oranı, **toplam sevkiyat**, **ürün bazında satış istatistiği (ad ile arama)**, en çok
  sipariş veren müşteriler.
- **Ürünler** — fiyat + dinamik "Ürün Bilgisi" (benzersiz etiket, sıra korunur); tablo + modal CRUD.
- **Müşteriler** — kategori (CRUD), **Google Maps linki ile konum** (kısa linkler backend'de
  çözülür), geçmiş siparişler; arama + kategori filtresi.
- **Siparişler** — çok kalemli + KDV, çoklu irsaliye foto ve fatura PDF (**"Kaydet" butonuyla**
  yükleme), sipariş dökümü PDF; teslimat geri bildirimi (iade/eksik). Müşteri adına göre arama +
  müşteri/durum/tarih filtresi. Sevkiyattaki (IN_SHIPMENT) sipariş düzenlenemez.
- **Kuryeler** — bilgi yönetimi (MVP1'de login yok).
- **Sevkiyat** — kurye + sevkiyat günü + tarih aralığı ile bekleyen (PENDING) siparişleri getirme,
  haritadan sıralı rota, **ücretsiz Google Maps paylaşım linki** (Directions kullanılmaz).
  Durum makinesi: **Taslak → Rapor Oluşturuldu → Başladı → Teslim Edildi (COMPLETED)**.
  Taslakta sipariş ekle/çıkar/sırala; teslimatta geri bildirim + tüm siparişleri "Teslim Edildi"
  yapan atomik işlem; sevkiyat listesi PDF. Başlık: `05.06.2026 — Kurye Adı`.

### Ortak liste özellikleri
Sıralanabilir sütunlar, sayfa başı 30 kayıt sayfalama, kalıcı filtreler (sessionStorage —
sayfa değiştirip dönünce korunur) ve "Filtreleri Temizle".

## Entegrasyonlar
- **PDF** — PDFKit; profesyonel şablon (başlık bandı, tablolu düzen, toplam kutusu). Türkçe
  karakter için gömülü **Roboto** fontu (`backend/assets/fonts/`).
- **Google Maps** — Places/Geocoding proxy, kısa link çözümleme (yer pini `!3d!4d` önceliği),
  ücretsiz rota linki.
- **Depolama** — Supabase Storage (private bucket + signed URL), yüklemeler backend üzerinden.

## Windows Installer (.exe) Üretimi

Uygulama tek bir sunucu olarak paketlenir: backend hem API'yi hem de web arayüzünü **tek
porttan (3000)** servis eder. Installer, **taşınabilir Node.js** çalıştırıcısını içerir —
hedef makinede Node.js kurulu olması gerekmez. Veritabanı uzak Supabase olduğundan
kurulumda ayrıca PostgreSQL gerekmez.

### Bu Mac'te derleme (çapraz derleme)
```bash
brew install makensis          # NSIS (tek seferlik)
./scripts/build-windows-installer.sh
# Çıktı: build/LojistikYonetim-Setup.exe
```

Script sırasıyla: web'i derler, backend'i derler + Windows Prisma engine'ini üretir,
tüm dosyaları + prod `node_modules`'u paketler, Windows için taşınabilir `node.exe` indirir
ve NSIS ile `LojistikYonetim-Setup.exe` üretir. (`makensis` yoksa hazırlığı yapıp durur;
kurup tekrar çalıştırın.)

### Windows makinede derleme (en sağlam)
```powershell
choco install nsis          # veya: scoop install nsis   (tek seferlik)
powershell -ExecutionPolicy Bypass -File .\scripts\build-windows-installer.ps1
# Çıktı: build\LojistikYonetim-Setup.exe
```
`build-windows-installer.ps1`, macOS script'iyle birebir aynı adımları Windows'ta yürütür
(NSIS'i PATH'te veya `C:\Program Files (x86)\NSIS` altında otomatik bulur).

> Çapraz derlemede (Mac) tüm bağımlılıklar saf-JS olduğundan çalışır; native olan yalnızca
> Prisma engine'dir, o da windows hedefiyle üretilir. Yine de birebir hedef ortam istiyorsanız
> Windows'ta veya GitHub Actions `windows-latest` runner'da derleyin.

### Kurulan uygulamanın çalışması (hedef Windows makinede)
1. `LojistikYonetim-Setup.exe` çalıştırılır → Program Files'a kurulur, Masaüstü/Başlat kısayolu oluşur.
2. **İlk açılışta** `.env` yoksa örnekten oluşturulur ve Not Defteri'nde açılır; yönetici
   **Supabase bağlantısı ve Google Maps anahtarını** girer, kaydeder.
3. Tekrar açılışta uygulama **konsol penceresi göstermeden**, sistem tepsisinde (sağ alt köşe,
   saatin yanındaki bildirim alanı) bir **simge** olarak çalışır ve tarayıcıda `http://localhost:3000`
   açılır.
4. Tepsi simgesine **sağ tıklayarak**: *Uygulamayı Aç*, *Yeniden Başlat*, *Kapat*. "Kapat" sunucuyu
   tamamen durdurur. (Çift tıklama da tarayıcıda açar.)

> Sorun giderme: Başlat menüsündeki **"… (Konsol - Sorun Giderme)"** kısayolu aynı sunucuyu
> görünür bir konsolda çalıştırır; hata mesajlarını burada görebilirsiniz. Ayrıca gizli çalışan
> sunucunun çıktıları kurulum klasöründeki `logs\server.err.log` / `server.out.log` dosyalarındadır.

> Veritabanı şeması (Prisma migrate) uzak Supabase'e **bir kez geliştirici tarafından**
> uygulanır; birden çok kurulum aynı Supabase'i kullandığından son kullanıcı kurulumları
> migration çalıştırmaz.

### Sorun giderme (Windows) — "pencere açılıp hemen kapanıyor"
Sunucu penceresi anında kapanıyorsa, node başlangıçta hata veriyor demektir. Sebebi görmek için
kurulum klasöründe (örn. `C:\Program Files\Lojistik Yonetim`) bir **cmd** açıp elle çalıştırın:

```bat
cd "C:\Program Files\Lojistik Yonetim"
runtime\node.exe dist\main.js
```

Ekrandaki hata en sık şu sebeplerden olur:
- `.env` içindeki **DATABASE_URL / Supabase bilgileri hatalı** ya da boş,
- **İnternet yok** veya Supabase projesi **duraklatılmış** (panelden Resume),
- `.env` hiç doldurulmamış (ilk açılışta launcher Not Defteri'nde açar).

Güncellenen launcher artık pencereyi açık tutar ve hatayı ekranda gösterir; kalıcı düzeltme için
installer'ı yeniden derleyip (`build-windows-installer.ps1`) yeniden kurun.

## MVP1 Kapsam Notları
- Kurye login'i / kurye mobil uygulaması yok (MVP2). Kuryelere PDF manuel verilir.
- Web tarafında tam auth/rol sistemi yok (MVP1 dışı).
- KDV sipariş bazında; ürün fiyatı × adet + KDV.
