export interface GeoPoint {
  lat: number;
  lng: number;
}

export function roundPoint(point: GeoPoint): GeoPoint {
  return {
    lat: Number(point.lat.toFixed(6)),
    lng: Number(point.lng.toFixed(6)),
  };
}

export function isTurkeyPoint(point: GeoPoint) {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= 35.8 &&
    point.lat <= 42.2 &&
    point.lng >= 25.6 &&
    point.lng <= 44.9
  );
}
