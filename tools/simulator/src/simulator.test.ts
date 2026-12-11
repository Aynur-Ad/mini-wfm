import { expect, it } from "vitest";
import { advanceWalker, createWalkers } from "./simulator.ts";
import type { Destination } from "./simulator.ts";
import { haversineM } from "./haversine.ts";
const orders: Destination[] = [
  { id: 1, status: "OPEN", location: { lat: 41, lng: 29 } },
  { id: 2, status: "OPEN", location: { lat: 41.009, lng: 29 } },
];
it("iş emrinin en fazla 100m yakınından, başka hedefe başlar", () => {
  const [walker] = createWalkers([7], orders, () => 0.5);
  expect(walker.target.id).toBe(1);
  expect(haversineM(walker.position, orders[1].location)).toBeLessThanOrEqual(
    100,
  );
  expect(walker.position).not.toBe(orders[1].location);
});
it("hedefte 30 saniye bekler, sonra farklı hedefe doğru hareket eder", () => {
  const initial = {
    userId: 7,
    position: { lat: 41.0089, lng: 29 },
    target: orders[1],
    waitingUntil: null,
  };
  const arrived = advanceWalker(initial, orders, 83.33, 10000, () => 0);
  expect(arrived).toMatchObject({
    position: orders[1].location,
    waitingUntil: 40000,
  });
  expect(advanceWalker(arrived, orders, 83.33, 39999, () => 0)).toBe(arrived);
  const next = advanceWalker(arrived, orders, 83.33, 40000, () => 0);
  expect(next.target.id).toBe(1);
  expect(next.position.lat).toBeLessThan(41.009);
  expect(next.waitingUntil).toBeNull();
  expect(initial.position.lat).toBe(41.0089);
  expect(arrived.position).toEqual(orders[1].location);
});
