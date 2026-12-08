import { divIcon } from "leaflet";
import { Marker, Tooltip } from "react-leaflet";
import { useTranslation } from "../../i18n/language";
import "./map-focus-marker.css";

const focusIcon = divIcon({
  className: "map-focus-marker",
  html: '<span class="map-focus-frame"><span class="map-focus-point"></span></span>',
  iconSize: [64, 64],
  iconAnchor: [32, 32],
});

export function MapFocusMarker({ lat, lng }: { lat: number; lng: number }) {
  const t = useTranslation();
  return (
    <Marker
      position={[lat, lng]}
      icon={focusIcon}
      zIndexOffset={1000}
      interactive={false}
      keyboard={false}
    >
      <Tooltip
        permanent
        direction="top"
        offset={[0, -35]}
        className="map-focus-label"
      >
        <strong>{t("Seçilen konum")}</strong>
        <br />
        {lat.toFixed(6)}, {lng.toFixed(6)}
      </Tooltip>
    </Marker>
  );
}
