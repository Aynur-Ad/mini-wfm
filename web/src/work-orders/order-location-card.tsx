import "./order-location-card.css";
import { lazy, Suspense, useId, useState } from "react";
import { EnvironmentOutlined } from "@ant-design/icons";
import { ReturnLink } from "../components/return-link";
import { useReturnNavigate } from "../navigation/use-smart-navigation";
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
  const navigate = useReturnNavigate();
  const [openedAt] = useState(Date.now);
  const location = order.location;
  if (
    !location ||
    !Number.isFinite(location.lat) ||
    !Number.isFinite(location.lng)
  )
    return null;
  const mapUrl = `/map?${new URLSearchParams({
    focusLat: String(location.lat),
    focusLng: String(location.lng),
  })}`;
  const overdue =
    ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(order.status) &&
    Date.parse(order.dueAt) < openedAt;
  return (
    <section className="order-location-card" aria-labelledby={heading}>
      <div className="order-location-heading">
        <h2 id={heading}>{t("Konum")}</h2>
        <ReturnLink to={mapUrl} className="order-location-open">
          <EnvironmentOutlined aria-hidden /> {t("Haritada görüntüle")}
        </ReturnLink>
      </div>
      {order.address && (
        <p>
          <ReturnLink to={mapUrl}>{order.address}</ReturnLink>
        </p>
      )}
      <ReturnLink to={mapUrl} className="order-location-coordinates">
        <small>
          {t("Enlem")}: {location.lat.toFixed(6)} · {t("Boylam")}:{" "}
          {location.lng.toFixed(6)}
        </small>
      </ReturnLink>
      <div className="order-location-map" aria-label={t("İş emri konumu")}>
        <Suspense fallback={<Spin />}>
          <LocationMap
            key={`${location.lat}:${location.lng}`}
            location={location}
            priority={order.priority}
            overdue={overdue}
            title={order.code}
            onOpenMap={() => navigate(mapUrl)}
          />
        </Suspense>
      </div>
    </section>
  );
}
