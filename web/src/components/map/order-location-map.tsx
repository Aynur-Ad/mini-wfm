import { useMemo } from "react";
import { Marker, useMapEvents } from "react-leaflet";
import { BaseMap } from "./base-map";
import { priorityPin } from "./priority-pin";
import type { Priority } from "../../work-orders/work-orders";
import "./map-markers.css";

function OpenMapOnClick({ onOpenMap }: { onOpenMap?: () => void }) {
  useMapEvents({ click: () => onOpenMap?.() });
  return null;
}

export function OrderLocationMap({
  location,
  priority,
  overdue,
  title,
  onOpenMap,
}: {
  location: { lat: number; lng: number };
  priority: Priority;
  overdue: boolean;
  title: string;
  onOpenMap?: () => void;
}) {
  const icon = useMemo(
    () => priorityPin(priority, overdue),
    [priority, overdue],
  );
  return (
    <BaseMap
      center={[location.lat, location.lng]}
      zoom={15}
      scrollWheelZoom={false}
    >
      <OpenMapOnClick onOpenMap={onOpenMap} />
      <Marker
        position={[location.lat, location.lng]}
        icon={icon}
        title={title}
        eventHandlers={{ click: () => onOpenMap?.() }}
      />
    </BaseMap>
  );
}
