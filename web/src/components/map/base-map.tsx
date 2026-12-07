import { useEffect } from "react";
import type { ReactNode } from "react";
import {
  AttributionControl,
  MapContainer,
  TileLayer,
  useMapEvents,
} from "react-leaflet";
import type { MapBounds } from "./map-bounds";
import "leaflet/dist/leaflet.css";

import { ISTANBUL_CENTER, ISTANBUL_ZOOM } from "./map-config";

function ViewportEvents({
  onBounds,
}: {
  onBounds: (bounds: MapBounds | null) => void;
}) {
  const map = useMapEvents({
    movestart() {
      onBounds(null);
    },
    moveend() {
      const bounds = map.getBounds();
      onBounds([
        bounds.getWest(),
        bounds.getSouth(),
        bounds.getEast(),
        bounds.getNorth(),
      ]);
    },
  });

  useEffect(() => {
    const publish = () => {
      const bounds = map.getBounds();
      onBounds([
        bounds.getWest(),
        bounds.getSouth(),
        bounds.getEast(),
        bounds.getNorth(),
      ]);
    };
    publish();
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, onBounds]);
  return null;
}

export function BaseMap({
  onBounds,
  children,
}: {
  onBounds: (bounds: MapBounds | null) => void;
  children?: ReactNode;
}) {
  return (
    <MapContainer
      className="work-order-map-canvas"
      center={ISTANBUL_CENTER}
      zoom={ISTANBUL_ZOOM}
      minZoom={5}
      maxZoom={19}
      attributionControl={false}
    >
      <AttributionControl position="bottomright" />
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      <ViewportEvents onBounds={onBounds} />
      {children}
    </MapContainer>
  );
}
