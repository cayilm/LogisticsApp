/**
 * Yapıştırılan bir Google Maps linkinden enlem/boylam çıkarmaya çalışır.
 * Desteklenen kalıplar: @lat,lng · ?q=lat,lng · !3dlat!4dlng · /lat,lng
 * Kısa linkler (maps.app.goo.gl) koordinat içermez → null döner (link yine saklanır).
 */
export function parseLatLngFromMapsUrl(
  url: string,
): { latitude: number; longitude: number } | null {
  if (!url) return null;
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
    if (m) {
      return { latitude: parseFloat(m[1]), longitude: parseFloat(m[2]) };
    }
  }
  return null;
}

/** Koordinattan tekil müşteri için Google Maps linki üretir. */
export function mapsLinkForCoords(lat: number | string, lng: number | string) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
