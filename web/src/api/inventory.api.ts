import { http } from "./http";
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
export async function all<T>(
  path: string,
  params?: object,
  signal?: AbortSignal,
) {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const r = await get<Page<T>>(path, { ...params, page, limit: 100 }, signal);
    out.push(...r.data);
    if (!r.data.length || out.length >= r.total) return out;
  }
}
export type TreeItem = Pick<Material, "id" | "code" | "unit" | "components">;

export function bom(id: number, quantity: number, signal: AbortSignal) {
  return get<{
    leaves: {
      materialId: number;
      code: string;
      quantity: number;
      unit: string;
    }[];
  }>("/materials/" + id + "/bom", { quantity }, signal);
}

export function impact(id: number, signal: AbortSignal) {
  return get<{
    kits: { materialId: number; code: string; steps: number }[];
    workOrders: { workOrderId: number; code: string; quantity: number }[];
    totalQuantity: number;
  }>("/materials/" + id + "/impact", undefined, signal);
}
interface Source {
  warehouseId: number;
  warehouseCode: string;
  materialId: number;
  materialCode: string;
  quantity: number;
  hours: number;
  isSubstitute: boolean;
}
export interface Need {
  materialId: number;
  code: string;
  unit: string;
  required: number;
  available: number;
  missing: number;
  sources: Source[];
}

type ListKind = "warehouses" | "materials";
export const inventoryApi = {
  bom,
  impact,
  list: (kind: ListKind, params: object, signal: AbortSignal) =>
    get<Page<Warehouse | Material>>("/" + kind, params, signal),
  teams: (signal: AbortSignal) =>
    all<{ id: number; name: string }>("/teams", { isActive: true }, signal),
  save: (kind: ListKind, payload: object, id?: number) =>
    id
      ? http.put<Material | Warehouse>("/" + kind + "/" + id, payload)
      : http.post<Material | Warehouse>("/" + kind, payload),
  remove: (kind: ListKind, id: number) =>
    http.delete<void>("/" + kind + "/" + id),
  warehouse: (id: number, signal: AbortSignal) =>
    get<Warehouse>("/warehouses/" + id, undefined, signal),
  warehouses: (signal: AbortSignal, active?: boolean) =>
    all<Warehouse>(
      "/warehouses",
      active === undefined ? undefined : { active },
      signal,
    ),
  materials: (signal: AbortSignal) =>
    all<Material>("/materials", undefined, signal),
  material: (id: number, signal: AbortSignal) =>
    get<Material & { tree: TreeItem[] }>("/materials/" + id, undefined, signal),
  stock: (id: number, params: object, signal: AbortSignal) =>
    get<Page<Stock>>("/warehouses/" + id + "/stock", params, signal),
  balance: (id: number, signal: AbortSignal, search?: string) =>
    all<Stock>(
      "/warehouses/" + id + "/stock",
      { hideZero: true, search },
      signal,
    ),
  movements: (params: object, signal: AbortSignal) =>
    get<Page<Movement>>("/stock/movements", params, signal),
  move: (
    id: number,
    operation: "in" | "out" | "transfer",
    v: Record<string, unknown>,
  ) =>
    http.post<unknown>(
      "/stock/" + operation,
      operation === "transfer"
        ? { ...v, fromWarehouseId: id }
        : { ...v, warehouseId: id },
    ),
  links: (id: number, v: { items: Warehouse["links"] }) =>
    http.put<Warehouse>("/warehouses/" + id + "/links", v),
  components: (id: number, v: { items: Material["components"] }) =>
    http.put<Material>("/materials/" + id + "/components", v),
  substitutes: (id: number, v: { ids: number[] }) =>
    http.put<Material>("/materials/" + id + "/substitutes", v),
  sources: (id: number, signal: AbortSignal) =>
    get<{ needs: Need[] }>(
      "/work-orders/" + id + "/material-sources",
      undefined,
      signal,
    ),
  consume: (id: number, data: { materialId: number; quantity: number }) =>
    http.post<unknown>("/work-orders/" + id + "/materials/consume", data),
};
