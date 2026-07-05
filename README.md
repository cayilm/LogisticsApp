# Lojistik / Dağıtım Yönetim Uygulaması

Dağıtım/lojistik operasyonlarının (ürün, müşteri, sipariş, kurye, sevkiyat) yönetildiği,
harita ve PDF entegrasyonlu bir uygulama. Teknik plan: `~/.claude/plans/rol-sen-k-demli-reactive-nest.md`.

## Yapı
- `backend/` — NestJS + Prisma + PostgreSQL (Supabase) REST API
- `web/` — React + Vite mobil-öncelikli responsive admin paneli
- (`mobile/` — kurye React Native uygulaması, MVP2)

## Backend Kurulum
```bash
cd backend
cp .env.example .env   # Supabase + Google Maps değerlerini doldurun
npm install
npm run prisma:generate
npm run prisma:migrate  # DB'ye şemayı uygular
npm run seed            # (opsiyonel) örnek veri
npm run start:dev
```
API: `http://localhost:3000/api/v1`

## Web Kurulum
```bash
cd web
cp .env.example .env
npm install
npm run dev
```
Uygulama: `http://localhost:5173`

## Güvenlik
Bağımlılık denetimi için bkz. `backend/SECURITY.md`. `npm run audit` ile taranır.

## Ana Modüller
- **Dashboard** — özet, ciro, durum dağılımı, iade oranı
- **Ürünler** — fiyat + dinamik "Ürün Bilgisi" (benzersiz etiket, sıralı)
- **Müşteriler** — kategori, Google konum, geçmiş siparişler
- **Siparişler** — kalemler + KDV, irsaliye foto (çoklu), fatura PDF, döküm PDF
- **Kuryeler** — bilgi yönetimi (MVP1'de login yok)
- **Sevkiyat** — kurye+tarih ile PENDING sipariş çekme, harita rota, durum makinesi
  (Taslak → Rapor Oluşturuldu → Başladı), teslimat geri bildirimi, PDF
