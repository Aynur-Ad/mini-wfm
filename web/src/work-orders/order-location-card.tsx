import { lazy, Suspense, useId, useState } from "react";
import { Spin } from "antd";
import type { WorkOrder } from "./work-orders";
import { useTranslation } from "../i18n/language";

const LocationMap = lazy(() =>
  import("../components/map/order-location-map").then((module) => ({
    default: module.OrderLocationMap,
  })),
);

export function OrderLocationCard({ order }: { order: WorkOrder }) {
  const t = useTranslation();
  const heading = useId();
  const [openedAt] = useState(Date.now);
  const location = order.location;
  if (
    !location ||
    !Number.isFinite(location.lat) ||
    !Number.isFinite(location.lng)
  )
    return null;
  const overdue =
    ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(order.status) &&
    Date.parse(order.dueAt) < openedAt;
  return (
    <section className="order-location-card" aria-labelledby={heading}>
      <h2 id={heading}>{t("Konum")}</h2>
      {order.address && <p>{order.address}</p>}
      <small>
        {t("Enlem")}: {location.lat.toFixed(6)} · {t("Boylam")}:{" "}
        {location.lng.toFixed(6)}
      </small>
      <div className="order-location-map" aria-label={t("İş emri konumu")}>
        <Suspense fallback={<Spin />}>
          <LocationMap
            key={`${location.lat}:${location.lng}`}
            location={location}
            priority={order.priority}
            overdue={overdue}
            title={order.code}
          />
        </Suspense>
      </div>
    </section>
  );
}
