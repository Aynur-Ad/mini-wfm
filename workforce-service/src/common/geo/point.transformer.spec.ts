import { describe, expect, it } from 'vitest';
import { normalizePoint, pointTransformer } from './point.transformer.js';

describe('PostGIS nokta dönüştürücüsü', () => {
  it('boylamı önce yazar, API sırasını geri getirir ve girdiyi değiştirmez', () => {
    const point = Object.freeze({ lat: 41.12345678, lng: 28.9857 });
    const stored = pointTransformer.to(point);
    expect(stored).toEqual({
      type: 'Point',
      coordinates: [28.9857, 41.123457],
    });
    expect(pointTransformer.from(stored)).toEqual({
      lat: 41.123457,
      lng: 28.9857,
    });
    expect(point.lat).toBe(41.12345678);
  });
  it('null ve eksik konumu null döndürür', () => {
    expect(pointTransformer.to(null)).toBeNull();
    expect(pointTransformer.to(undefined)).toBeNull();
    expect(pointTransformer.from(null)).toBeNull();
  });
  it.each([
    { lat: 28.9857, lng: 41.037 },
    { lat: NaN, lng: 29 },
    { lat: 41, lng: Infinity },
    { lat: 42.2000001, lng: 29 },
  ])('yuvarlamadan önce geçersiz konumu reddeder: %j', (point) => {
    expect(() => normalizePoint(point)).toThrow(
      'Konum Türkiye sınırları dışında',
    );
  });
});
