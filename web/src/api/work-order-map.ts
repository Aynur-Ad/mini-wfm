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

export async function getWorkOrderMap(bbox: string, signal?: AbortSignal) {
  const { data } = await http.get<WorkOrderMapResponse>("/work-orders/map", {
    params: { bbox },
    signal,
  });
  return data;
}
