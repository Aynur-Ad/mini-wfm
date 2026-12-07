// API sırası: batı, güney, doğu, kuzey (önce boylam).
export type MapBounds = readonly [number, number, number, number];
export type MapArea =
  | { kind: "ready"; bbox: string }
  | { kind: "pending" | "too-large" | "outside" };

export function mapArea(bounds: MapBounds | null): MapArea {
  if (!bounds || bounds.some((value) => !Number.isFinite(value)))
    return { kind: "pending" };
  const [west, south, east, north] = bounds;
  if (west >= east || south >= north) return { kind: "pending" };
  if (east - west > 1 + 1e-12 || north - south > 1 + 1e-12)
    return { kind: "too-large" };
  // MWFM-48 API'si yalnızca Türkiye sınırları içindeki alanları kabul eder.
  // Kenardaki görünümün yalnızca desteklenen kısmını sorgula.
  const clipped = [
    Math.max(west, 25.6),
    Math.max(south, 35.8),
    Math.min(east, 44.9),
    Math.min(north, 42.2),
  ];
  if (clipped[0] >= clipped[2] || clipped[1] >= clipped[3])
    return { kind: "outside" };
  // Dışa yuvarlama, görünümün kenarındaki kayıtların kaybolmasını önler.
  const rounded = clipped.map(
    (value, index) =>
      (index < 2 ? Math.floor(value * 1000) : Math.ceil(value * 1000)) / 1000,
  );
  if (
    rounded[2] - rounded[0] > 1 + 1e-12 ||
    rounded[3] - rounded[1] > 1 + 1e-12
  )
    return { kind: "too-large" };
  return {
    kind: "ready",
    bbox: rounded.map((value) => value.toFixed(3)).join(","),
  };
}
