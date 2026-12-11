import { useId, useState } from "react";
import { Card, Pagination, Switch, Tabs } from "antd";
import { BellOutlined } from "@ant-design/icons";
import {
  NotificationReadAllButton,
  NotificationUnreadCount,
} from "../components/notification-actions";
import "./operations.css";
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
    query = useAccountNotifications(page, unread),
    filterId = useId();
  return (
    <section className="operations-page account-notifications-page">
      <PageHeader title={t("Bildirimler")} />
      <div className="operations-intro">
        <span className="operations-emblem">
          <BellOutlined aria-hidden />
        </span>
        <div>
          <h2>{t("Hesap bildirimlerim")}</h2>
          <p>
            {t(
              "Size iletilen iş emri bildirimlerini görüntüleyin ve takip edin.",
            )}
          </p>
        </div>
      </div>
      <Card className="account-notification-card">
        <div className="account-notifications-toolbar">
          <label className="notification-unread-filter" htmlFor={filterId}>
            <Switch
              id={filterId}
              checked={unread}
              onChange={(value) => {
                setUnread(value);
                setPage(1);
              }}
              aria-label={t("Yalnız okunmamışlar")}
            />
            <span>{t("Yalnız okunmamışlar")}</span>
          </label>
          <NotificationUnreadCount count={query.count.data?.count} />
          <NotificationReadAllButton query={query} />
        </div>
        <AccountNotificationFeed query={query} unreadOnly={unread} />
        <div className="notification-pagination">
          <Pagination
            current={page}
            total={query.list.data?.total ?? 0}
            pageSize={10}
            showSizeChanger={false}
            onChange={setPage}
          />
        </div>
      </Card>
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
