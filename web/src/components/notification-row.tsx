import { Button } from "antd";
import {
  ArrowRightOutlined,
  BellOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
  ScheduleOutlined,
} from "@ant-design/icons";
import { useLanguage, useTranslation } from "../i18n/language";
import { notificationOrderCode } from "../utils/reporting";
import "./notification-center.css";
interface NotificationRowProps {
  item: {
    id: number;
    type: string;
    title: string;
    body: string;
    createdAt: string;
    readAt?: string | null;
  };
  onOpen?: () => void;
  wholeRow?: boolean;
  busy?: boolean;
  disabled?: boolean;
}
export function NotificationRow({
  item,
  onOpen,
  wholeRow = false,
  busy = false,
  disabled = false,
}: NotificationRowProps) {
  const t = useTranslation(),
    language = useLanguage();
  const overdue = item.type === "workOrderOverdue";
  const assigned = item.type === "workOrderAssigned";
  const unread = item.readAt === null;
  const code = notificationOrderCode(item.body);
  const kind = overdue ? "overdue" : assigned ? "assigned" : "other";
  const type = overdue
    ? t("Gecikme bildirimi")
    : assigned
      ? t("İş emri ataması")
      : t("Bildirim");
  const title = overdue
    ? t("İş emri gecikti")
    : assigned
      ? t("Yeni iş emri atandı")
      : item.title;
  const content = (
    <>
      <span className="notice-icon" aria-hidden="true">
        {overdue ? (
          <ClockCircleOutlined />
        ) : assigned ? (
          <ScheduleOutlined />
        ) : (
          <BellOutlined />
        )}
      </span>
      <span className="notice-copy">
        <span className="notice-meta">
          <span className="notice-type">{type}</span>
          {item.readAt !== undefined && (
            <span className="notice-read-state">
              {unread ? (
                <span className="notice-unread-dot" aria-hidden="true" />
              ) : (
                <CheckCircleOutlined aria-hidden />
              )}
              {unread ? t("Okunmadı") : t("Okundu")}
            </span>
          )}
        </span>
        <strong className="notice-title">{title}</strong>
        {code && <span className="notice-code">{code}</span>}
        <span className="notice-body">{item.body}</span>
        <time className="notice-date" dateTime={item.createdAt}>
          {new Intl.DateTimeFormat(language, {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(item.createdAt))}
        </time>
        {!wholeRow && onOpen && (
          <Button
            type="text"
            className="notice-action"
            icon={<ArrowRightOutlined aria-hidden />}
            loading={busy}
            disabled={disabled}
            onClick={onOpen}
          >
            {t("İş emrini aç")}
          </Button>
        )}
      </span>
      {wholeRow && (
        <span className="notice-open-icon" aria-hidden="true">
          {busy ? <LoadingOutlined /> : <ArrowRightOutlined />}
        </span>
      )}
    </>
  );
  return (
    <li className={`notice-item${unread ? " is-unread" : ""}`} data-kind={kind}>
      {wholeRow && onOpen ? (
        <button
          className="notice-row notice-row-button"
          type="button"
          disabled={disabled || busy}
          aria-busy={busy}
          onClick={onOpen}
        >
          {content}
        </button>
      ) : (
        <div className="notice-row">{content}</div>
      )}
    </li>
  );
}
