import { http } from "./http";
import type { Priority, Status } from "../work-orders/work-orders";

export interface WorkOrderMapItem {
  id: number;
  code: string;
  title: string;
  priority: Priority;
  status: Status;
  teamId: number | null;
  dueAt: string;
  location: { lat: number; lng: number };
  address: string | null;
  isOverdue: boolean;
}

export interface WorkOrderMapResponse {
  items: WorkOrderMapItem[];
  truncated: boolean;
}

export interface WorkOrderMapFilters {
  status?: Status[];
  priority?: Priority;
  teamId?: number;
  overdue?: boolean;
}

export async function getWorkOrderMap(
  bbox: string,
  signal?: AbortSignal,
  filters: WorkOrderMapFilters = {},
) {
  const params = new URLSearchParams({ bbox });
  filters.status?.forEach((status) => params.append("status", status));
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.teamId) params.set("teamId", String(filters.teamId));
  if (filters.overdue) params.set("overdue", "true");
  const { data } = await http.get<WorkOrderMapResponse>("/work-orders/map", {
    params,
    signal,
  });
  return data;
}
