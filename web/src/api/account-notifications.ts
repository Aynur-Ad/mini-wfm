import { http } from "./http";
export interface AccountNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  entityType: string | null;
  entityId: number | null;
}
export interface NotificationPage {
  data: AccountNotification[];
  total: number;
  page: number;
  limit: number;
}
export async function myNotifications(
  page = 1,
  unreadOnly = false,
  signal?: AbortSignal,
): Promise<NotificationPage> {
  return (
    await http.get<NotificationPage>("/me/notifications", {
      params: { page, unreadOnly },
      signal,
    })
  ).data;
}
export async function unreadNotificationCount(
  signal?: AbortSignal,
): Promise<{ count: number }> {
  return (
    await http.get<{ count: number }>("/me/notifications/unread-count", {
      signal,
    })
  ).data;
}
export async function readNotification(
  id: number,
): Promise<AccountNotification> {
  return (await http.patch<AccountNotification>(`/me/notifications/${id}/read`))
    .data;
}
export async function readAllNotifications(): Promise<{ updated: number }> {
  return (await http.post<{ updated: number }>("/me/notifications/read-all"))
    .data;
}
