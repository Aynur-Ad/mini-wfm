import { useEffect, useMemo } from "react";
import { Marker, useMap, useMapEvents } from "react-leaflet";
import type { Marker as LeafletMarker } from "leaflet";
import { BaseMap } from "./base-map";
import { ISTANBUL_CENTER } from "./map-config";
import { priorityPin } from "./priority-pin";
import { useTranslation } from "../../i18n/language";
import type { Priority } from "../../work-orders/work-orders";
import { roundPoint } from "../../utils/location";
import type { GeoPoint } from "../../utils/location";
import "./map-markers.css";

function MapEvents({
  onChange,
  disabled,
}: {
  onChange: (point: GeoPoint) => void;
  disabled: boolean;
}) {
  useMapEvents({
    click(event) {
      if (!disabled) onChange(roundPoint(event.latlng));
    },
  });
  return null;
}

function FocusPoint({ point }: { point: GeoPoint | null }) {
  const map = useMap();
  useEffect(() => {
    if (point)
      map.setView([point.lat, point.lng], Math.max(15, map.getZoom()), {
        animate: false,
      });
  }, [map, point]);
  return null;
}

export function LocationPickerMap({
  value,
  focus,
  priority,
  disabled,
  onChange,
}: {
  value: GeoPoint | null;
  focus: GeoPoint | null;
  priority: Priority;
  disabled: boolean;
  onChange: (point: GeoPoint) => void;
}) {
  const t = useTranslation();
  const icon = useMemo(() => priorityPin(priority, false), [priority]);
  return (
    <BaseMap
      center={value ? [value.lat, value.lng] : ISTANBUL_CENTER}
      zoom={value ? 15 : 12}
      scrollWheelZoom={false}
    >
      <MapEvents onChange={onChange} disabled={disabled} />
      <FocusPoint point={focus} />
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          title={t("Seçilen konum")}
          icon={icon}
          draggable={!disabled}
          eventHandlers={{
            dragend(event) {
              if (!disabled)
                onChange(
                  roundPoint((event.target as LeafletMarker).getLatLng()),
                );
            },
          }}
        />
      )}
    </BaseMap>
  );
}
