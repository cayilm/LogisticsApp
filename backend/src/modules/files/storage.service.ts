import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase Storage sarmalayıcısı. Yüklemeler backend üzerinden yapılır;
 * veritabanında yalnızca bucket + path referansı tutulur.
 */
@Injectable()
export class StorageService {
  private readonly client: SupabaseClient;

  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      // Yapılandırma eksikse çalışma zamanında net hata verelim.
      this.client = null as unknown as SupabaseClient;
    } else {
      this.client = createClient(url, key, {
        auth: { persistSession: false },
      });
    }
  }

  private ensureClient(): SupabaseClient {
    if (!this.client) {
      throw new InternalServerErrorException(
        'Supabase yapılandırması eksik (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).',
      );
    }
    return this.client;
  }

  async upload(
    bucket: string,
    path: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<void> {
    const { error } = await this.ensureClient()
      .storage.from(bucket)
      .upload(path, buffer, { contentType: mimeType, upsert: false });
    if (error) {
      throw new InternalServerErrorException(
        `Dosya yüklenemedi: ${error.message}`,
      );
    }
  }

  async createSignedUrl(
    bucket: string,
    path: string,
    expiresInSeconds = 3600,
  ): Promise<string> {
    const { data, error } = await this.ensureClient()
      .storage.from(bucket)
      .createSignedUrl(path, expiresInSeconds);
    if (error || !data) {
      throw new InternalServerErrorException(
        `İndirme bağlantısı oluşturulamadı: ${error?.message}`,
      );
    }
    return data.signedUrl;
  }

  async remove(bucket: string, path: string): Promise<void> {
    await this.ensureClient().storage.from(bucket).remove([path]);
  }
}
