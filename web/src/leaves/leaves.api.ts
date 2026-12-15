import { http } from "../api/http";
export type LeaveStatus =
  "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "EXPIRED";
export interface Leave {
  id: number;
  workforceUserId: number;
  personName: string;
  type: string;
  startDate: string;
  endDate: string;
  workdays: number;
  reason: string | null;
  status: LeaveStatus;
  createdByName: string;
  decisionNote: string | null;
}
export interface LeaveInput {
  workforceUserId: number;
  type: string;
  startDate: string;
  endDate: string;
  reason?: string;
}
export interface LeaveFilters {
  page: number;
  status?: string;
  workforceUserId?: number;
  from?: string;
  to?: string;
}
export const leaveKeys = ["leaves"];
export function leaveFilters(
  params: URLSearchParams,
  personId?: number,
): LeaveFilters {
  const page = Number(params.get("page") ?? 1),
    onDate = params.get("onDate") || undefined;
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    status: params.get("status") || (onDate ? "APPROVED" : undefined),
    workforceUserId:
      personId ?? (Number(params.get("workforceUserId")) || undefined),
    from: params.get("from") || onDate,
    to: params.get("to") || onDate,
  };
}
export async function getLeaves(params: LeaveFilters, signal?: AbortSignal) {
  return (
    await http.get<{
      data: Leave[];
      total: number;
      page: number;
      limit: number;
    }>("/leaves", { params, signal })
  ).data;
}
export async function getLeave(id: number, signal?: AbortSignal) {
  return (await http.get<Leave>(`/leaves/${id}`, { signal })).data;
}
export async function createLeave(data: LeaveInput) {
  return (await http.post<Leave>("/leaves", data)).data;
}
export async function decideLeave(
  id: number,
  action: "approve" | "reject" | "cancel",
  note?: string,
) {
  return (await http.post<Leave>(`/leaves/${id}/${action}`, { note })).data;
}
