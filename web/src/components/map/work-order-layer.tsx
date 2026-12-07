import { useMemo } from "react";
import { Marker, Popup } from "react-leaflet";
import { MarkerClusters } from "./marker-clusters";
import { priorityPin } from "./priority-pin";
import { useTranslation } from "../../i18n/language";
import { PriorityTag, StatusTag } from "../../work-orders/order-ui";
import { priorityLabels } from "../../work-orders/work-orders";
import { ReturnLink } from "../return-link";
import type { WorkOrderMapItem } from "../../api/work-order-map";
import type { Team } from "../../types";
import "./map-markers.css";

function OrderMarker({
  item,
  teamName,
}: {
  item: WorkOrderMapItem;
  teamName: string;
}) {
  const t = useTranslation();
  const icon = useMemo(
    () => priorityPin(item.priority, item.isOverdue),
    [item.priority, item.isOverdue],
  );
  const title = `${item.code} · ${t(priorityLabels[item.priority])}${item.isOverdue ? ` · ${t("Gecikmiş")}` : ""}`;
  return (
    <Marker
      key={title}
      position={[item.location.lat, item.location.lng]}
      icon={icon}
      title={title}
    >
      <Popup>
        <div className="work-order-map-popup">
          <strong>{item.code}</strong>
          <h2>{item.title}</h2>
          <div>
            <StatusTag status={item.status} />{" "}
            <PriorityTag priority={item.priority} />
          </div>
          {item.isOverdue && (
            <span className="map-overdue-label">{t("Gecikmiş")}</span>
          )}
          <p>
            {t("Ekip")}: {teamName}
          </p>
          <ReturnLink to={`/work-orders/${item.id}`}>
            {t("Detaya git")}
          </ReturnLink>
        </div>
      </Popup>
    </Marker>
  );
}

export function WorkOrderLayer({
  items,
  teams,
}: {
  items: WorkOrderMapItem[];
  teams: Team[];
}) {
  const t = useTranslation();
  const names = new Map(teams.map((team) => [team.id, team.name]));
  return (
    <MarkerClusters>
      {items.map((item) => (
        <OrderMarker
          key={item.id}
          item={item}
          teamName={
            item.teamId === null
              ? t("Atanmamış")
              : (names.get(item.teamId) ?? t("Ekip #{id}", { id: item.teamId }))
          }
        />
      ))}
    </MarkerClusters>
  );
}
