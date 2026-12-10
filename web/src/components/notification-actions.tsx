import { Button } from "antd";
import { CheckOutlined } from "@ant-design/icons";
import type { useAccountNotifications } from "../hooks/use-account-notifications";
import { useTranslation } from "../i18n/language";
type Notifications = ReturnType<typeof useAccountNotifications>;
export function NotificationReadAllButton({ query }: { query: Notifications }) {
  const t = useTranslation();
  return (
    <Button
      className="notification-read-all"
      icon={<CheckOutlined aria-hidden />}
      disabled={!query.count.data?.count}
      loading={query.readAll.isPending}
      onClick={() => query.readAll.mutate()}
    >
      {t("Tümünü okundu işaretle")}
    </Button>
  );
}
export function NotificationUnreadCount({ count }: { count?: number }) {
  const t = useTranslation();
  if (count === undefined) return null;
  return (
    <span
      className="notification-unread-count"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {t("{count} okunmamış", { count })}
    </span>
  );
}
