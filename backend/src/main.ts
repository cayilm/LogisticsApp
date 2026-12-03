import { join } from 'path';
import { config as loadEnv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import WS from 'ws';
import { AppModule } from './app.module';

// Paketlenmiş taşınabilir Node.js sürümü (v20) native global WebSocket içermiyor
// (bu ancak Node 22+ ile geliyor); @supabase/supabase-js'in realtime istemcisi
// bunu arıyor ve yoksa başlangıçta çöküyor. Global'i burada dolduruyoruz.
if (typeof (globalThis as unknown as { WebSocket?: unknown }).WebSocket === 'undefined') {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = WS;
}

// .env'i her koşulda doğru yerden yükle: hem çalışma dizini (cwd) hem de
// derlenmiş dosyanın bir üstü (paket kurulumunda kurulum klasörü). İlk bulunan geçerlidir.
loadEnv({ path: join(process.cwd(), '.env') });
loadEnv({ path: join(__dirname, '..', '.env') });

// BigInt (örn. File.sizeBytes) JSON'a serileştirilebilsin.
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

async function bootstrap() {
  // Zorunlu yapılandırma kontrolü — eksikse net Türkçe mesaj.
  if (!process.env.DATABASE_URL) {
    // eslint-disable-next-line no-console
    console.error(
      '\n[HATA] DATABASE_URL tanımlı değil. .env dosyasına Supabase bağlantısını girin.\n',
    );
    process.exit(1);
  }

  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',') ?? '*',
  });

  const port = process.env.PORT ?? 3000;
  // Yalnızca localhost (127.0.0.1) — backend ağa açılmaz, sadece bu makinedeki UX erişir.
  await app.listen(port, '127.0.0.1');
  // eslint-disable-next-line no-console
  console.log(`Uygulama hazır: http://localhost:${port}`);
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('\n[BAŞLATMA HATASI] Sunucu başlatılamadı:\n', err?.message ?? err);
  // Windows launcher penceresinin açık kalıp hatayı göstermesi için hata koduyla çık.
  process.exit(1);
});
