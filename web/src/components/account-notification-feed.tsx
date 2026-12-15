import { Alert, Button, Empty, Spin } from "antd";
import { useReturnNavigate } from "../navigation/use-smart-navigation";
import { useTranslation } from "../i18n/language";
import type { useAccountNotifications } from "../hooks/use-account-notifications";
import type { AccountNotification } from "../api/account-notifications";
import { NotificationRow } from "./notification-row";
export function AccountNotificationFeed({
  query,
  onOpen,
  unreadOnly = false,
}: {
  query: ReturnType<typeof useAccountNotifications>;
  onOpen?: () => void;
  unreadOnly?: boolean;
}) {
  const t = useTranslation(),
    navigate = useReturnNavigate();
  async function open(item: AccountNotification) {
    try {
      const updated = await query.read.mutateAsync(item.id);
      if (
        ["WORK_ORDER", "LEAVE"].includes(updated.entityType ?? "") &&
        updated.entityId !== null &&
        Number.isSafeInteger(updated.entityId) &&
        updated.entityId > 0
      ) {
        onOpen?.();
        void navigate(
          `/${updated.entityType === "LEAVE" ? "leaves" : "work-orders"}/${updated.entityId}`,
        );
      }
    } catch {
      /* Mutation displays the error; allow retry. */
    }
  }
  if (query.list.isPending)
    return (
      <div
        className="notification-loading"
        role="status"
        aria-label={t("Bildirimler yükleniyor")}
      >
        <Spin />
      </div>
    );
  if (query.list.isError)
    return (
      <Alert
        type="error"
        title={t("Bildirimler yüklenemedi")}
        action={
          <Button onClick={() => void query.list.refetch()}>
            {t("Yenile")}
          </Button>
        }
      />
    );
  return (
    <>
      {(query.read.isError || query.readAll.isError) && (
        <Alert type="error" title={t("Bildirim güncellenemedi")} />
      )}
      {query.list.data?.data.length ? (
        <ul className="account-notification-feed">
          {query.list.data.data.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              wholeRow
              busy={query.read.isPending && query.read.variables === item.id}
              onOpen={() => void open(item)}
            />
          ))}
        </ul>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <span className="notification-empty-copy">
              <strong>
                {unreadOnly
                  ? t("Okunmamış bildiriminiz bulunmuyor.")
                  : t("Bildiriminiz bulunmuyor.")}
              </strong>
              <span>
                {unreadOnly
                  ? t(
                      "Diğer bildirimlerinizi görmek için okunmamış filtresini kapatabilirsiniz.",
                    )
                  : t("Size iletilen iş emri bildirimleri burada listelenir.")}
              </span>
            </span>
          }
        />
      )}
    </>
  );
}
