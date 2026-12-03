import type { ValueTransformer } from 'typeorm';

export interface Point {
  lat: number;
  lng: number;
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number];
}

export function normalizePoint(value: Point): Point {
  if (
    !value ||
    !Number.isFinite(value.lat) ||
    !Number.isFinite(value.lng) ||
    value.lat < 35.8 ||
    value.lat > 42.2 ||
    value.lng < 25.6 ||
    value.lng > 44.9
  )
    throw new RangeError('Konum Türkiye sınırları dışında');
  return {
    lat: Number(value.lat.toFixed(6)),
    lng: Number(value.lng.toFixed(6)),
  };
}

// API: {lat,lng}; PostGIS/GeoJSON: [lng,lat]. Raw SQL and ORM share this converter.
export const pointTransformer = {
  to(value: Point | null | undefined): GeoPoint | null {
    if (value == null) return null;
    const point = normalizePoint(value);
    return { type: 'Point', coordinates: [point.lng, point.lat] };
  },
  from(value: GeoPoint | null | undefined): Point | null {
    if (value == null) return null;
    return { lat: value.coordinates[1], lng: value.coordinates[0] };
  },
} satisfies ValueTransformer;
