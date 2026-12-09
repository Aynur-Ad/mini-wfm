import { describe, expect, it } from 'vitest';
import { normalizePolygon } from './polygon.js';
const square = {
  type: 'Polygon',
  coordinates: [
    [
      [29, 41],
      [29.01, 41],
      [29.01, 41.01],
      [29, 41.01],
      [29, 41],
    ],
  ],
};
describe('GeoJSON Polygon doğrulama', () => {
  it('boylam/enlem sırasını korur, 6 haneye yuvarlar ve girdiyi değiştirmez', () => {
    const input = structuredClone(square);
    input.coordinates[0][1][0] = 29.012345678;
    const result = normalizePolygon(input);
    expect(result.coordinates[0][1]).toEqual([29.012346, 41]);
    expect(input.coordinates[0][1][0]).toBe(29.012345678);
  });
  it.each([
    null,
    {},
    { type: 'Point', coordinates: [29, 41] },
    { type: 'Polygon', coordinates: [] },
    {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          [29.01, 41],
          [29, 41],
        ],
      ],
    },
    {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          [29.01, 41],
          [29.01, 41.01],
          [29, 41.01],
        ],
      ],
    },
    {
      type: 'Polygon',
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
      type: 'Polygon',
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
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          [Infinity, 41],
          [29.01, 41.01],
          [29, 41],
        ],
      ],
    },
    {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          ['29.01', 41],
          [29.01, 41.01],
          [29, 41],
        ],
      ],
    },
    {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          [29.01, 42.2000001],
          [29.01, 41.01],
          [29, 41],
        ],
      ],
    },
    {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41, 0],
          [29.01, 41],
          [29.01, 41.01],
          [29, 41, 0],
        ],
      ],
    },
    {
      type: 'Polygon',
      coordinates: [Array.from({ length: 501 }, () => [29, 41])],
    },
  ])('geçersiz yapı/koordinat reddedilir: %j', (value) =>
    expect(() => normalizePolygon(value)).toThrow(),
  );
  it('500 nokta sınırını bütün halkaların toplamına uygular', () => {
    expect(() =>
      normalizePolygon({
        type: 'Polygon',
        coordinates: [Array.from({ length: 500 }, () => [29, 41])],
      }),
    ).not.toThrow();
    expect(() =>
      normalizePolygon({
        type: 'Polygon',
        coordinates: [
          Array.from({ length: 497 }, () => [29, 41]),
          square.coordinates[0],
        ],
      }),
    ).toThrow('500');
  });
  it('delik halkalarını da doğrular ve kapalı halkaları korur', () => {
    expect(
      normalizePolygon({
        ...square,
        coordinates: [
          ...square.coordinates,
          [
            [29.001, 41.001],
            [29.002, 41.001],
            [29.002, 41.002],
            [29.001, 41.001],
          ],
        ],
      }).coordinates,
    ).toHaveLength(2);
  });
});
