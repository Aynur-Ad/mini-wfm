import { describe, expect, it } from "vitest";
import { normalizePolygon, polygonPositions, zoneColor } from "./zone-geometry";
const area = {
  type: "Polygon",
  coordinates: [
    [
      [29, 41],
      [29.01, 41],
      [29.01, 41.01],
      [29, 41],
    ],
  ],
};
describe("Bölge geometri dönüşümü", () => {
  it("GeoJSONdan Leaflete geçerken boylam/enlem sırasını her halkada çevirir", () => {
    const source = {
      ...area,
      coordinates: [
        ...area.coordinates,
        [
          [29.001, 41.001],
          [29.002, 41.001],
          [29.002, 41.002],
          [29.001, 41.001],
        ],
      ],
    };
    const normalized = normalizePolygon(source),
      positions = polygonPositions(normalized);
    expect(positions[0][0]).toEqual([41, 29]);
    expect(positions[1][0]).toEqual([41.001, 29.001]);
    expect(normalized.coordinates).toEqual(source.coordinates);
  });
  it("6 ondalığa yuvarlar; kaynağı değiştirmez", () => {
    const source = structuredClone(area);
    source.coordinates[0][1][0] = 29.012345678;
    expect(normalizePolygon(source).coordinates[0][1][0]).toBe(29.012346);
    expect(source.coordinates[0][1][0]).toBe(29.012345678);
  });
  it.each([
    null,
    {},
    { type: "Point", coordinates: [29, 41] },
    { type: "Polygon", coordinates: [] },
    {
      type: "Polygon",
      coordinates: [
        [
          [41, 29],
          [41.01, 29],
          [41.01, 29.01],
          [41, 29],
        ],
      ],
    },
    {
      type: "Polygon",
      coordinates: [
        [
          [29, 41],
          [29.01, 41],
          [29.01, 41.01],
        ],
      ],
    },
    {
      type: "Polygon",
      coordinates: [
        [
          [29, 41],
          [NaN, 41],
          [29.01, 41.01],
          [29, 41],
        ],
      ],
    },
    {
      type: "Polygon",
      coordinates: [Array.from({ length: 501 }, () => [29, 41])],
    },
  ])("geçersiz çizimi kaydetmeden reddeder: %j", (input) =>
    expect(() => normalizePolygon(input)).toThrow(),
  );
  it("ekip rengi sıralamadan bağımsız ve ilk 100 ekip için farklıdır", () => {
    const colors = Array.from({ length: 100 }, (_, i) => zoneColor(i + 1));
    expect(new Set(colors).size).toBe(100);
    expect(zoneColor(7)).toBe(colors[6]);
  });
});
