import { useId, useRef, useState } from "react";
import { Badge, Button, Popover } from "antd";
import { ArrowRightOutlined, BellOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { useAccountNotifications } from "../hooks/use-account-notifications";
import { useTranslation } from "../i18n/language";
import { AccountNotificationFeed } from "./account-notification-feed";
import {
  NotificationReadAllButton,
  NotificationUnreadCount,
} from "./notification-actions";
import "./notification-center.css";
export function NotificationBell() {
  const [open, setOpen] = useState(false),
    query = useAccountNotifications(1, false, open),
    t = useTranslation(),
    contentId = useId(),
    bell = useRef<HTMLButtonElement>(null);
  function closeOnEscape(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      bell.current?.focus();
    }
  }
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      title={
        <div className="notification-popover-heading" onKeyDown={closeOnEscape}>
          <div className="notification-popover-title">
            <strong>{t("Bildirimler")}</strong>
            <NotificationUnreadCount count={query.count.data?.count} />
          </div>
          <NotificationReadAllButton query={query} />
        </div>
      }
      content={
        <section
          id={contentId}
          className="account-notification-popover"
          aria-label={t("Bildirim listesi")}
          onKeyDown={closeOnEscape}
        >
          <div
            className="notification-popover-scroll"
            tabIndex={0}
            aria-label={t("Son bildirimler")}
          >
            <AccountNotificationFeed
              query={query}
              onOpen={() => setOpen(false)}
            />
          </div>
          <Link
            className="notification-popover-footer"
            to="/notifications"
            onClick={() => setOpen(false)}
          >
            {t("Tüm bildirimleri gör")}
            <ArrowRightOutlined aria-hidden />
          </Link>
        </section>
      }
    >
      <Badge count={query.count.data?.count ?? 0} overflowCount={99}>
        <Button
          ref={bell}
          aria-label={t("Bildirimler")}
          title={t("Bildirimler")}
          aria-expanded={open}
          aria-controls={open ? contentId : undefined}
          onKeyDown={closeOnEscape}
          icon={<BellOutlined aria-hidden />}
        />
      </Badge>
    </Popover>
  );
}
