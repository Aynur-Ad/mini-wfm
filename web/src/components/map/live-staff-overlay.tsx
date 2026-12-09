import { useState } from "react";
import { LayerGroup, LayersControl, Marker, Tooltip } from "react-leaflet";
import { Alert, Button, Spin } from "antd";
import { useLiveStaff } from "../../hooks/use-live-staff";
import { useTranslation } from "../../i18n/language";
import { minutesAgo } from "../../utils/live-staff";
import { staffPin } from "./staff-pin";
import "./live-staff.css";
export function LiveStaffOverlay({ teamId }: { teamId?: number }) {
  const t = useTranslation();
  const [enabled, setEnabled] = useState(false);
  const query = useLiveStaff(enabled, teamId);
  return (
    <LayersControl.Overlay name={t("Canlı personel")}>
      <LayerGroup
        eventHandlers={{
          add: () => setEnabled(true),
          remove: () => setEnabled(false),
        }}
      >
        {enabled &&
          query.items.map((row) => (
            <Marker
              key={row.id}
              position={[row.location.lat, row.location.lng]}
              icon={staffPin(row, query.now)}
              title={`${row.firstName} ${row.lastName}`}
              zIndexOffset={500}
            >
              <Tooltip>
                <div className="live-staff-tooltip">
                  <strong>
                    {row.firstName} {row.lastName}
                  </strong>
                  <span>{row.teamName ?? t("Ekipsiz")}</span>
                  <span>
                    {t("{minutes} dk önce", {
                      minutes: minutesAgo(row.recordedAt, query.now),
                    })}
                  </span>
                </div>
              </Tooltip>
            </Marker>
          ))}
      </LayerGroup>
      {enabled && (
        <div className="map-live-staff-message" aria-live="polite">
          {query.isError ? (
            <Alert
              type="warning"
              showIcon
              title={t("Canlı personel yüklenemedi")}
              description={t(
                "Konumlar güncel olmayabilir. Yeniden bağlantı kurulunca otomatik yenilenir.",
              )}
              action={
                <Button size="small" onClick={() => void query.refetch()}>
                  {t("Yenile")}
                </Button>
              }
            />
          ) : query.isPending ? (
            <span role="status">
              <Spin size="small" /> {t("Canlı personel yükleniyor")}
            </span>
          ) : (
            <span role="status">
              {query.items.length
                ? t("{count} çevrimiçi personel", { count: query.items.length })
                : t("Çevrimiçi personel bulunamadı.")}
            </span>
          )}
          <small>
            {t("10 saniyede bir yenilenir · 3 dakikadan eski konumlar gri")}
          </small>
        </div>
      )}
    </LayersControl.Overlay>
  );
}
