import { useState } from "react";
import { Pagination, Switch, Tabs } from "antd";
import { PageHeader } from "../components/page-header";
import { AccountNotificationFeed } from "../components/account-notification-feed";
import { useAccountNotifications } from "../hooks/use-account-notifications";
import { useTranslation } from "../i18n/language";
import { NotificationsPage } from "./notifications-page";
import "../components/notification-center.css";
function MyFeed() {
  const t = useTranslation(),
    [page, setPage] = useState(1),
    [unread, setUnread] = useState(false),
    query = useAccountNotifications(page, unread);
  return (
    <section>
      <PageHeader title={t("Bildirimler")} />
      <div className="account-notifications-heading">
        <Switch
          checked={unread}
          onChange={(value) => {
            setUnread(value);
            setPage(1);
          }}
          aria-label={t("Yalnız okunmamışlar")}
        />
        <span>{t("Yalnız okunmamışlar")}</span>
      </div>
      <AccountNotificationFeed query={query} />
      <Pagination
        current={page}
        total={query.list.data?.total ?? 0}
        pageSize={10}
        showSizeChanger={false}
        onChange={setPage}
      />
    </section>
  );
}
export function AccountNotificationsPage() {
  const t = useTranslation();
  return (
    <Tabs
      destroyOnHidden
      items={[
        {
          key: "account",
          label: t("Hesap bildirimlerim"),
          children: <MyFeed />,
        },
        {
          key: "staff",
          label: t("Personel bildirimleri"),
          children: <NotificationsPage />,
        },
      ]}
    />
  );
}
