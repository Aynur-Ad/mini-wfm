import { useState } from "react";
import { Badge, Button, Popover } from "antd";
import { BellOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { useAccountNotifications } from "../hooks/use-account-notifications";
import { useTranslation } from "../i18n/language";
import { AccountNotificationFeed } from "./account-notification-feed";
import "./notification-center.css";
export function NotificationBell() {
  const [open, setOpen] = useState(false),
    query = useAccountNotifications(1, false, open),
    t = useTranslation();
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      title={t("Bildirimler")}
      content={
        <div className="account-notification-popover">
          <AccountNotificationFeed
            query={query}
            onOpen={() => setOpen(false)}
          />
          <Link to="/notifications" onClick={() => setOpen(false)}>
            {t("Tüm bildirimler")}
          </Link>
        </div>
      }
    >
      <Badge count={query.count.data?.count ?? 0} overflowCount={99}>
        <Button
          aria-label={t("Bildirimler")}
          title={t("Bildirimler")}
          icon={<BellOutlined aria-hidden />}
        />
      </Badge>
    </Popover>
  );
}
