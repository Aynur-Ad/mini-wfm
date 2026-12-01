import { http } from "./http";
import type { Status } from "../work-orders/work-orders";
export interface OperationalNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  workforceUserId: number;
  createdAt: string;
}
export interface NotificationPage {
  data: OperationalNotification[];
  total: number;
  page: number;
  limit: number;
}
export interface NotificationFilters {
  workforceUserId: number;
  type?: string;
  from?: string;
  to?: string;
  page: number;
  limit: number;
}
export async function getNotifications(
  params: NotificationFilters,
  signal?: AbortSignal,
) {
  return (
    await http.get<NotificationPage>("/notifications", { params, signal })
  ).data;
}
export interface TeamSummary {
  teamId: number;
  teamName: string;
  activeMemberCount: number;
  workOrderCounts: Record<Status, number>;
  overdueWorkOrderCount: number;
  totalShiftHours: number;
}
export async function getTeamSummary(
  from: string,
  to: string,
  signal?: AbortSignal,
) {
  return (
    await http.get<TeamSummary[]>("/reports/team-summary", {
      params: { from, to },
      signal,
    })
  ).data;
}
