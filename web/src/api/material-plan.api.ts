import { http } from "./http";

export interface Planned {
  materialId: number;
  code: string;
  name: string;
  unit: string;
  quantity: number;
}

export interface MaterialPlan {
  version: number;
  items: Planned[];
}

export interface PlanUpdate {
  version: number;
  items: Pick<Planned, "materialId" | "quantity">[];
}

export async function getMaterialPlan(id: number, signal?: AbortSignal) {
  return (
    await http.get<MaterialPlan>(`/work-orders/${id}/materials/plan`, {
      signal,
    })
  ).data;
}

export async function saveMaterialPlan(id: number, update: PlanUpdate) {
  return (await http.put<Planned[]>(`/work-orders/${id}/materials`, update))
    .data;
}
