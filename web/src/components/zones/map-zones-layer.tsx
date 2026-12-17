import { WarehouseOverlay } from "../../inventory/warehouse-overlay";
import { LiveStaffOverlay } from "../map/live-staff-overlay";
import { LayersControl, LayerGroup } from "react-leaflet";
import { Alert, Button } from "antd";
import { useZones } from "../../hooks/use-zones";
import { useTranslation } from "../../i18n/language";
import { ZonePolygons } from "./zone-polygons";
import "./zones.css";
export function MapZonesLayer({
  teamId,
  compact = false,
}: {
  teamId?: number;
  compact?: boolean;
}) {
  const query = useZones(),
    t = useTranslation();
  return (
    <>
      <LayersControl collapsed={compact} position="bottomright">
        <LayersControl.Overlay checked name={t("Bölgeler")}>
          <LayerGroup>
            <ZonePolygons zones={query.data ?? []} />
          </LayerGroup>
        </LayersControl.Overlay>
        <LiveStaffOverlay teamId={teamId} />
        <WarehouseOverlay />
      </LayersControl>
      {query.isError && (
        <div className="map-zones-message">
          <Alert
            showIcon
            type="warning"
            title={t("Bölgeler yüklenemedi")}
            action={
              <Button size="small" onClick={() => void query.refetch()}>
                {t("Yenile")}
              </Button>
            }
          />
        </div>
      )}
    </>
  );
}
