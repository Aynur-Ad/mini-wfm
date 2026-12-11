import { useTranslation } from "../i18n/language";
import { Tag } from "antd";
import { priorityLabels, statusLabels } from "./work-orders";
import type { Priority, Status } from "./work-orders";
import type { CSSProperties } from "react";
import { priorityVisuals } from "./priority-visuals";

export function PriorityLabel({ priority }: { priority: Priority }) {
  const t = useTranslation();
  return (
    <span className="priority-label">
      <img
        src={priorityVisuals[priority].icon}
        width={20}
        height={20}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <span>{t(priorityLabels[priority])}</span>
    </span>
  );
}

export function PriorityTag({ priority }: { priority: Priority }) {
  const visual = priorityVisuals[priority];
  return (
    <Tag
      className="order-chip"
      data-priority={priority}
      style={
        {
          "--state-ink": visual.color,
          "--state-fill": visual.background,
        } as CSSProperties
      }
    >
      <PriorityLabel priority={priority} />
    </Tag>
  );
}

export function StatusTag({ status }: { status: Status }) {
  const t = useTranslation();
  return (
    <Tag className="order-chip" data-status={status}>
      {t(statusLabels[status])}
    </Tag>
  );
}
