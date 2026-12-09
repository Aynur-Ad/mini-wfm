import { describe, expect, it } from "vitest";
import { haversineM } from "./haversine.ts";
import { moveToward } from "./move.ts";
describe("P10 — plandaki elle hesaplanan örnekler", () => {
  it.each([
    [{ lat: 41, lng: 29 }, { lat: 42, lng: 29 }, 111194.9, 0.1],
    [{ lat: 41.037, lng: 28.9857 }, { lat: 40.9923, lng: 29.0233 }, 5887, 1],
    [{ lat: 41, lng: 29 }, { lat: 41, lng: 29 }, 0, 0],
  ])("haversineM(%j,%j)", (a, b, expected, tolerance) => {
    expect(Math.abs(haversineM(a, b) - expected)).toBeLessThanOrEqual(
      tolerance,
    );
    expect(haversineM(b, a)).toBeCloseTo(haversineM(a, b), 6);
  });
  it.each([
    [1, 41.000749, false],
    [12, 41.008993, false],
    [13, 41.009, true],
  ])("%i adım: konum ve hedefi aşmama", (steps, lat, arrived) => {
    let position = { lat: 41, lng: 29 },
      last = false;
    const target = Object.freeze({ lat: 41.009, lng: 29 });
    for (let i = 0; i < steps; i++) {
      const result = moveToward(Object.freeze(position), target, 83.33);
      position = result.position;
      last = result.arrived;
      expect(position.lat).toBeLessThanOrEqual(target.lat);
    }
    expect(position.lat).toBeCloseTo(lat, 6);
    expect(position.lng).toBe(29);
    expect(last).toBe(arrived);
    if (steps === 12)
      expect(haversineM(position, target)).toBeCloseTo(0.79434, 2);
    if (arrived) expect(position).toEqual(target);
  });
  it.each([
    [{ lat: 41, lng: 29 }, { lat: 41, lng: 29 }, 0, true],
    [{ lat: 41, lng: 29 }, { lat: 41.009, lng: 29 }, 2000, true],
    [{ lat: 41, lng: 29 }, { lat: 41.009, lng: 29 }, 0, false],
  ])(
    "aynı konum, büyük adım ve sıfır adım",
    (current, target, step, arrived) => {
      const before = { ...current };
      const result = moveToward(
        Object.freeze(current),
        Object.freeze(target),
        step,
      );
      expect(result.arrived).toBe(arrived);
      expect(current).toEqual(before);
      expect(result.position).not.toBe(current);
      expect(result.position).toEqual(arrived ? target : current);
    },
  );
  it.each([-1, NaN, Infinity])("geçersiz adımı reddeder: %s", (step) =>
    expect(() =>
      moveToward({ lat: 41, lng: 29 }, { lat: 42, lng: 30 }, step),
    ).toThrow(),
  );
  it.each([
    [41, 29, 40, 28],
    [40, 29, 42, 31],
    [41, 31, 40, 29],
  ])("iki eksende de hedefi aşmaz", (lat, lng, endLat, endLng) => {
    const start = { lat, lng },
      target = { lat: endLat, lng: endLng };
    for (const step of [1, 83.33, 100000, 500000]) {
      const { position } = moveToward(start, target, step);
      expect(position.lat).toBeGreaterThanOrEqual(Math.min(lat, endLat));
      expect(position.lat).toBeLessThanOrEqual(Math.max(lat, endLat));
      expect(position.lng).toBeGreaterThanOrEqual(Math.min(lng, endLng));
      expect(position.lng).toBeLessThanOrEqual(Math.max(lng, endLng));
    }
  });
});
