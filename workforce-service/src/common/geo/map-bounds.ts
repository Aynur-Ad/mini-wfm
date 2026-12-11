export type MapBounds = [number, number, number, number];

export function parseMapBounds(value: unknown): MapBounds {
  if (typeof value !== 'string')
    throw new RangeError('bbox dört sayı olmalı: minLng,minLat,maxLng,maxLat');
  const parts = value.split(',').map((part) => part.trim());
  if (
    parts.length !== 4 ||
    parts.some(
      (part) => !/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(part),
    )
  ) {
    throw new RangeError('bbox dört sayı olmalı: minLng,minLat,maxLng,maxLat');
  }
  const bounds = parts.map(Number) as MapBounds;
  const [minLng, minLat, maxLng, maxLat] = bounds;
  if (bounds.some((part) => !Number.isFinite(part)))
    throw new RangeError('bbox sonlu sayılardan oluşmalı');
  if (minLng >= maxLng || minLat >= maxLat)
    throw new RangeError('bbox alt sınırları üst sınırlardan küçük olmalı');
  if (minLat < 35.8 || maxLat > 42.2 || minLng < 25.6 || maxLng > 44.9) {
    throw new RangeError('Konum Türkiye sınırları dışında');
  }
  // Sınırda bir derecelik alan, kayan nokta çıkarma hatasıyla reddedilmesin.
  if (maxLng - minLng > 1 + 1e-12 || maxLat - minLat > 1 + 1e-12) {
    throw new RangeError('Haritayı yakınlaştırın');
  }
  return bounds;
}
