import { validPage } from "./policy";
import { http } from "../api/http";
export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}
export interface Warehouse {
  id: number;
  code: string;
  name: string;
  type: "CENTRAL" | "REGIONAL" | "VEHICLE";
  active: boolean;
  teamId: number | null;
  location: { lat: number; lng: number } | null;
  links: { toWarehouseId: number; transferHours: number }[];
}
export interface Material {
  id: number;
  code: string;
  name: string;
  unit: "PIECE" | "METER" | "KG";
  isKit: boolean;
  active: boolean;
  components: { componentId: number; quantity: number }[];
  substitutes: { substituteId: number }[];
}
export interface Stock {
  materialId: number;
  code: string;
  name: string;
  unit: string;
  quantity: number;
  version: number;
}
export interface Movement {
  id: string;
  type: string;
  materialId: number;
  materialCode: string;
  quantity: number;
  unit: string;
  fromWarehouseId: number | null;
  toWarehouseId: number | null;
  workOrderId: number | null;
  fromCode: string | null;
  toCode: string | null;
  actorName: string;
  note: string | null;
  createdAt: string;
}
export const inventoryKey = ["inventory"];
export async function get<T>(
  path: string,
  params?: object,
  signal?: AbortSignal,
) {
  return (await http.get<T>(path, { params, signal })).data;
}
export async function all<T>(path: string, params?: object) {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const r = await get<Page<T>>(path, { ...params, page, limit: 100 });
    out.push(...r.data);
    if (!r.data.length || out.length >= r.total) return out;
  }
}
export const unitLabels: Record<string, string> = {
  PIECE: "adet",
  METER: "metre",
  KG: "kg",
};
export const typeLabels: Record<string, string> = {
  CENTRAL: "Merkez",
  REGIONAL: "Bölge",
  VEHICLE: "Araç",
};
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
