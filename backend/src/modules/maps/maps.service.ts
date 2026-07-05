import { Injectable, InternalServerErrorException } from '@nestjs/common';

/**
 * Google Maps proxy servisi. API anahtarı yalnızca backend'de tutulur ve
 * hiçbir zaman istemciye gönderilmez. Places / Geocoding çağrıları buradan geçer.
 */
@Injectable()
export class MapsService {
  private get apiKey(): string {
    const key = process.env.GOOGLE_MAPS_SERVER_API_KEY;
    if (!key) {
      throw new InternalServerErrorException(
        'Google Maps yapılandırması eksik (GOOGLE_MAPS_SERVER_API_KEY).',
      );
    }
    return key;
  }

  private async fetchJson(url: string): Promise<any> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new InternalServerErrorException(
        `Google Maps isteği başarısız (${res.status}).`,
      );
    }
    return res.json();
  }

  async placesAutocomplete(input: string) {
    const url = new URL(
      'https://maps.googleapis.com/maps/api/place/autocomplete/json',
    );
    url.searchParams.set('input', input);
    url.searchParams.set('language', 'tr');
    url.searchParams.set('key', this.apiKey);
    const data = await this.fetchJson(url.toString());
    // Yalnızca gerekli alanları döneriz.
    return (data.predictions ?? []).map((p: any) => ({
      placeId: p.place_id,
      description: p.description,
    }));
  }

  async placeDetails(placeId: string) {
    const url = new URL(
      'https://maps.googleapis.com/maps/api/place/details/json',
    );
    url.searchParams.set('place_id', placeId);
    url.searchParams.set('language', 'tr');
    url.searchParams.set('fields', 'geometry,formatted_address,place_id');
    url.searchParams.set('key', this.apiKey);
    const data = await this.fetchJson(url.toString());
    const r = data.result;
    if (!r) return null;
    return {
      placeId: r.place_id,
      addressText: r.formatted_address,
      latitude: r.geometry?.location?.lat ?? null,
      longitude: r.geometry?.location?.lng ?? null,
    };
  }

  async geocode(address: string) {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', address);
    url.searchParams.set('language', 'tr');
    url.searchParams.set('key', this.apiKey);
    const data = await this.fetchJson(url.toString());
    const r = data.results?.[0];
    if (!r) return null;
    return {
      placeId: r.place_id,
      addressText: r.formatted_address,
      latitude: r.geometry?.location?.lat ?? null,
      longitude: r.geometry?.location?.lng ?? null,
    };
  }

  private extractLatLng(
    url: string,
  ): { latitude: number; longitude: number } | null {
    // Öncelik: gerçek pin (!3d!4d) > q= > görüntü merkezi (@) > genel yol kalıbı.
    const patterns = [
      /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
      /[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/,
      /[?&]query=(-?\d+\.\d+),(-?\d+\.\d+)/,
      /[?&]destination=(-?\d+\.\d+),(-?\d+\.\d+)/,
      /@(-?\d+\.\d+),(-?\d+\.\d+)/,
      /\/(-?\d+\.\d+),(-?\d+\.\d+)/,
    ];
    for (const re of patterns) {
      const m = url.match(re);
      if (m) return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
    }
    return null;
  }

  /**
   * Google Maps kısa linkini (maps.app.goo.gl / goo.gl/maps) izleyerek
   * tam URL'ye çözer ve koordinatı çıkarır. Doğrudan koordinatlı linkler de desteklenir.
   */
  async resolveUrl(url: string): Promise<{
    resolvedUrl: string;
    latitude: number | null;
    longitude: number | null;
  }> {
    // Önce ham linkte koordinat var mı?
    const direct = this.extractLatLng(url);
    if (direct) {
      return { resolvedUrl: url, latitude: direct.latitude, longitude: direct.longitude };
    }
    let resolvedUrl = url;
    try {
      // Yönlendirmeleri takip et; final URL koordinatı içerir.
      const res = await fetch(url, { redirect: 'follow' });
      resolvedUrl = res.url || url;
      // Bazı durumlarda koordinat gövdede olabilir.
      let coords = this.extractLatLng(resolvedUrl);
      if (!coords) {
        const body = await res.text();
        coords = this.extractLatLng(body);
      }
      return {
        resolvedUrl,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
      };
    } catch {
      return { resolvedUrl, latitude: null, longitude: null };
    }
  }

  /**
   * Ücretsiz Google Maps URL şeması ile paylaşılabilir rota linki üretir.
   * Directions API kullanılmaz.
   */
  buildRouteUrl(
    stops: { latitude: number; longitude: number }[],
  ): string | null {
    if (stops.length === 0) return null;
    const coords = stops.map((s) => `${s.latitude},${s.longitude}`);
    const origin = coords[0];
    const destination = coords[coords.length - 1];
    const waypoints = coords.slice(1, -1);

    const url = new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api', '1');
    url.searchParams.set('origin', origin);
    url.searchParams.set('destination', destination);
    if (waypoints.length > 0) {
      url.searchParams.set('waypoints', waypoints.join('|'));
    }
    url.searchParams.set('travelmode', 'driving');
    return url.toString();
  }
}
