export * from "../api/inventory.api";
import type { Warehouse } from "../api/inventory.api";
import { validPage } from "./policy";
export function movementFilters(params: URLSearchParams) {
  const q: Record<string, string | number> = {
    page: validPage(params.get("page")),
  };
  for (const key of ["warehouseId", "materialId", "type", "from", "to"]) {
    const v = params.get(key);
    if (v) q[key] = v;
  }
  return q;
}

export function fixedWarehouses(rows: Warehouse[]) {
  return rows.filter((w) => w.active && w.type !== "VEHICLE" && w.location);
}
