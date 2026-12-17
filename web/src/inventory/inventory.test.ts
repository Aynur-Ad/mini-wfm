import { it, expect } from "vitest";
import { movementFilters } from "./api";
import { fixedWarehouses } from "./api";
import type { Warehouse } from "./api";
it("restores every movement filter from the URL", () => {
  expect(
    movementFilters(
      new URLSearchParams(
        "warehouseId=1&materialId=2&type=CONSUME&from=2026-12-14&to=2026-12-18&page=3",
      ),
    ),
  ).toEqual({
    warehouseId: "1",
    materialId: "2",
    type: "CONSUME",
    from: "2026-12-14",
    to: "2026-12-18",
    page: 3,
  });
});
it("vehicle, inactive and unlocated depots never enter the map layer", () => {
  const base = {
    id: 1,
    code: "W",
    name: "W",
    active: true,
    type: "REGIONAL",
    location: { lat: 41, lng: 29 },
    teamId: null,
    links: [],
  } as Warehouse;
  expect(
    fixedWarehouses([
      base,
      { ...base, id: 2, type: "VEHICLE" },
      { ...base, id: 3, active: false },
      { ...base, id: 4, location: null },
    ]),
  ).toEqual([base]);
});
