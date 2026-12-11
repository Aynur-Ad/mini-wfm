import { expect, it } from "vitest";
import {
  minutesAgo,
  onlineStaff,
  staffColor,
  staffInitials,
} from "./live-staff";
import { zoneColor } from "./zone-geometry";
import type { LiveStaff } from "../api/live-staff.api";
const now = Date.parse("2026-12-09T12:00:00Z");
const row: LiveStaff = {
  id: 1,
  firstName: "Ayşe",
  lastName: "İnce",
  teamId: 7,
  teamName: "Batı",
  location: { lat: 41, lng: 29 },
  recordedAt: new Date(now).toISOString(),
};
it.each([
  [0, true, false],
  [180000, true, false],
  [180001, true, true],
  [299999, true, true],
  [300000, false, true],
  [480000, false, true],
])("zaman sınırları %i ms", (age, online, grey) => {
  const value = { ...row, recordedAt: new Date(now - age).toISOString() };
  expect(onlineStaff([value], now).length).toBe(online ? 1 : 0);
  expect(staffColor(value, now)).toBe(grey ? "#6b7280" : zoneColor(7));
});
it("ekip filtresi, bozuk tarih ve ters koordinatı eler", () => {
  expect(
    onlineStaff(
      [
        row,
        { ...row, id: 2, teamId: 8 },
        { ...row, recordedAt: "invalid" },
        { ...row, location: { lat: 29, lng: 41 } },
      ],
      now,
      7,
    ),
  ).toEqual([row]);
});
it("baş harfleri ve göreli zaman; ekipsiz personel desteklenir", () => {
  expect(staffInitials("  ilker", " şen ")).toBe("İŞ");
  expect(staffInitials("", "")).toBe("?");
  expect(minutesAgo(new Date(now - 125000).toISOString(), now)).toBe(2);
  expect(minutesAgo(new Date(now + 30000).toISOString(), now)).toBe(0);
  expect(staffColor({ ...row, teamId: null }, now)).toBe("#134e4a");
});
