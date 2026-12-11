import { useEffect } from "react";
import type { ReactNode } from "react";
import {
  AttributionControl,
  MapContainer,
  TileLayer,
  useMapEvents,
  useMap,
} from "react-leaflet";
import type { MapBounds } from "./map-bounds";
import "leaflet/dist/leaflet.css";
import "./base-map.css";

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
  }, [map, onBounds]);
  return null;
}

function MapResize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export function BaseMap({
  onBounds,
  children,
  center = ISTANBUL_CENTER,
  zoom = ISTANBUL_ZOOM,
  scrollWheelZoom = true,
}: {
  onBounds?: (bounds: MapBounds | null) => void;
  children?: ReactNode;
  center?: [number, number];
  zoom?: number;
  scrollWheelZoom?: boolean;
}) {
  return (
    <MapContainer
      className="work-order-map-canvas"
      center={center}
      zoom={zoom}
      scrollWheelZoom={scrollWheelZoom}
      minZoom={5}
      maxZoom={19}
      attributionControl={false}
      zoomAnimation={false}
      fadeAnimation={false}
      markerZoomAnimation={false}
    >
      <AttributionControl position="bottomright" />
      <TileLayer
        className="corporate-map-tiles"
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      <MapResize />
      {onBounds && <ViewportEvents onBounds={onBounds} />}
      {children}
    </MapContainer>
  );
}
