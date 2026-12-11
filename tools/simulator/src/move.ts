import { haversineM } from "./haversine.ts";
import type { Point } from "./haversine.ts";
export function moveToward(
  current: Point,
  target: Point,
  stepM: number,
): { position: Point; arrived: boolean } {
  if (!Number.isFinite(stepM) || stepM < 0)
    throw new Error("Adım mesafesi negatif veya geçersiz olamaz");
  const distance = haversineM(current, target);
  if (distance <= stepM) return { position: { ...target }, arrived: true };
  const ratio = stepM / distance;
  return {
    position: {
      lat: current.lat + (target.lat - current.lat) * ratio,
      lng: current.lng + (target.lng - current.lng) * ratio,
    },
    arrived: false,
  };
}
