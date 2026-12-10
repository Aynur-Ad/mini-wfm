import { Alert, Button, Empty, Spin } from "antd";
import { useReturnNavigate } from "../navigation/use-smart-navigation";
import { useLanguage, useTranslation } from "../i18n/language";
import type { useAccountNotifications } from "../hooks/use-account-notifications";
import type { AccountNotification } from "../api/account-notifications";
export function AccountNotificationFeed({
  query,
  onOpen,
}: {
  query: ReturnType<typeof useAccountNotifications>;
  onOpen?: () => void;
}) {
  const t = useTranslation(),
    language = useLanguage(),
    navigate = useReturnNavigate();
  async function open(item: AccountNotification) {
    try {
      const updated = await query.read.mutateAsync(item.id);
      if (
        updated.entityType === "WORK_ORDER" &&
        updated.entityId !== null &&
        Number.isSafeInteger(updated.entityId) &&
        updated.entityId > 0
      ) {
        onOpen?.();
        void navigate(`/work-orders/${updated.entityId}`);
      }
    } catch {
      /* Mutation displays the error; allow retry. */
    }
  }
  if (query.list.isPending)
    return <Spin aria-label={t("Bildirimler yükleniyor")} />;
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
      <Button
        size="small"
        disabled={!query.count.data?.count}
        loading={query.readAll.isPending}
        onClick={() => query.readAll.mutate()}
      >
        {t("Tümünü okundu işaretle")}
      </Button>
      {query.list.data?.data.length ? (
        <ul className="account-notification-feed">
          {query.list.data.data.map((item) => (
            <li key={item.id} className={item.readAt ? "" : "is-unread"}>
              <Button
                type="text"
                block
                loading={
                  query.read.isPending && query.read.variables === item.id
                }
                onClick={() => void open(item)}
              >
                <span>
                  <strong>{item.title}</strong>
                  <span>{item.body}</span>
                  <time dateTime={item.createdAt}>
                    {new Intl.DateTimeFormat(language, {
                      dateStyle: "short",
                      timeStyle: "short",
                    }).format(new Date(item.createdAt))}
                  </time>
                </span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty description={t("Bildiriminiz bulunmuyor.")} />
      )}
    </>
  );
}
