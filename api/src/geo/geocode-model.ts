export interface GeocodeResult {
  label: string;
  location: { lat: number; lng: number };
}
export interface GeocodeResponse {
  results: GeocodeResult[];
  source: 'cache' | 'provider';
}
export const GEOCODE_SUCCESS_TTL = 30 * 24 * 60 * 60;
export const GEOCODE_EMPTY_TTL = 24 * 60 * 60;
export const normalizeGeocodeQuery = (value: string) =>
  value.trim().replace(/\s+/gu, ' ').toLocaleLowerCase('tr-TR');
export const geocodeKey = (query: string) => `mwfm:geo:geocode:${query}`;

export function isGeocodeResults(value: unknown): value is GeocodeResult[] {
  return (
    Array.isArray(value) &&
    value.length <= 5 &&
    value.every((item: unknown) => {
      if (!item || typeof item !== 'object') return false;
      const row = item as Partial<GeocodeResult>;
      return (
        typeof row.label === 'string' &&
        row.label.trim().length > 0 &&
        row.location != null &&
        typeof row.location.lat === 'number' &&
        typeof row.location.lng === 'number' &&
        Number.isFinite(row.location.lat) &&
        Number.isFinite(row.location.lng) &&
        row.location.lat >= 35.8 &&
        row.location.lat <= 42.2 &&
        row.location.lng >= 25.6 &&
        row.location.lng <= 44.9
      );
    })
  );
}
