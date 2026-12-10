import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "../auth/use-session";
import { usePageVisible } from "./use-visible-polling";
import {
  myNotifications,
  unreadNotificationCount,
  readNotification,
  readAllNotifications,
} from "../api/account-notifications";
export function useAccountNotifications(
  page = 1,
  unreadOnly = false,
  open = true,
) {
  const { account } = useSession(),
    visible = usePageVisible(),
    client = useQueryClient(),
    id = account.data?.id;
  const key = ["my-notifications", id];
  const active = Boolean(id) && visible;
  const count = useQuery({
    queryKey: [...key, "count"],
    queryFn: ({ signal }) => unreadNotificationCount(signal),
    enabled: active,
    refetchInterval: active ? 30000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const list = useQuery({
    queryKey: [...key, "list", page, unreadOnly],
    queryFn: ({ signal }) => myNotifications(page, unreadOnly, signal),
    enabled: active && open,
    refetchInterval: active && open ? 30000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const invalidate = () => client.invalidateQueries({ queryKey: key });
  const read = useMutation({
    mutationFn: readNotification,
    onSuccess: invalidate,
  });
  const readAll = useMutation({
    mutationFn: readAllNotifications,
    onSuccess: invalidate,
  });
  return { count, list, read, readAll };
}
