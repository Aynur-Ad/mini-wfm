import type { LiveStaff } from "../api/live-staff.api";
import { zoneColor } from "./zone-geometry";
export const ONLINE_MS = 5 * 60_000;
export const STALE_MS = 3 * 60_000;
export function staffInitials(firstName: string, lastName: string) {
  return (
    [firstName, lastName]
      .map((name) => Array.from(name.trim())[0] ?? "")
      .join("")
      .toLocaleUpperCase("tr-TR") || "?"
  );
}
export function onlineStaff<T extends LiveStaff>(
  rows: T[],
  now: number,
  teamId?: number,
): T[] {
  return rows.filter((row) => {
    const recorded = Date.parse(row.recordedAt),
      point = row.location;
    return (
      Number.isFinite(recorded) &&
      now - recorded < ONLINE_MS &&
      (teamId === undefined || row.teamId === teamId) &&
      point &&
      Number.isFinite(point.lat) &&
      Number.isFinite(point.lng) &&
      point.lat >= 35.8 &&
      point.lat <= 42.2 &&
      point.lng >= 25.6 &&
      point.lng <= 44.9
    );
  });
}
export function staffColor(row: LiveStaff, now: number): string {
  return now - Date.parse(row.recordedAt) > STALE_MS
    ? "#6b7280"
    : row.teamId === null
      ? "#134e4a"
      : zoneColor(row.teamId);
}
export function minutesAgo(recordedAt: string, now: number) {
  return Math.max(0, Math.floor((now - Date.parse(recordedAt)) / 60000));
}
