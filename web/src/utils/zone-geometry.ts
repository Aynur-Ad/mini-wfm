export interface ZonePolygon {
  type: "Polygon";
  coordinates: [number, number][][];
}

// GeoJSON positions are always [longitude, latitude]. Validate before rounding.
export function normalizePolygon(value: unknown): ZonePolygon {
  if (!value || typeof value !== "object")
    throw new RangeError("GeoJSON Polygon gerekli");
  const polygon = value as { type?: unknown; coordinates?: unknown };
  if (
    polygon.type !== "Polygon" ||
    !Array.isArray(polygon.coordinates) ||
    polygon.coordinates.length === 0
  )
    throw new RangeError("GeoJSON Polygon gerekli");
  let count = 0;
  const coordinates = polygon.coordinates.map((ring: unknown) => {
    if (!Array.isArray(ring) || ring.length < 4)
      throw new RangeError("Her halka en az 4 nokta içermeli");
    count += ring.length;
    if (count > 500)
      throw new RangeError("Poligon en fazla 500 nokta içerebilir");
    const positions = ring.map((position: unknown): [number, number] => {
      if (
        !Array.isArray(position) ||
        position.length !== 2 ||
        !position.every((v) => typeof v === "number" && Number.isFinite(v))
      )
        throw new RangeError(
          "Koordinatlar [lng, lat] biçiminde iki sonlu sayı olmalı",
        );
      const [lng, lat] = position as [number, number];
      if (lat < 35.8 || lat > 42.2 || lng < 25.6 || lng > 44.9)
        throw new RangeError("Konum Türkiye sınırları dışında");
      return [Number(lng.toFixed(6)), Number(lat.toFixed(6))];
    });
    const first = ring[0] as number[],
      last = ring[ring.length - 1] as number[];
    if (first[0] !== last[0] || first[1] !== last[1])
      throw new RangeError(
        "Poligon halkası kapalı olmalı; ilk ve son nokta aynı olmalı",
      );
    return positions;
  });
  return { type: "Polygon", coordinates };
}

export function polygonPositions(area: ZonePolygon): [number, number][][] {
  return area.coordinates.map((ring) => ring.map(([lng, lat]) => [lat, lng]));
}
export function zoneColor(teamId: number): string {
  return `hsl(${((teamId * 137.508) % 360).toFixed(3)}, 62%, 38%)`;
}
export function samePolygon(
  a: ZonePolygon | null,
  b: ZonePolygon | null,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
