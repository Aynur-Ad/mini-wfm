import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Spin } from "antd";
import { getNearbyStaff } from "../api/live-staff.api";
import { useVisibleClock } from "../hooks/use-visible-polling";
import { useLanguage, useTranslation } from "../i18n/language";
import {
  minutesAgo,
  onlineStaff,
  staffColor,
  staffInitials,
} from "../utils/live-staff";
import type { WorkOrder } from "./work-orders";
import "../components/map/live-staff.css";
export function NearbyStaffCard({ order }: { order: WorkOrder }) {
  const t = useTranslation(),
    language = useLanguage(),
    heading = useId();
  const hasLocation = Boolean(
    order.location &&
    Number.isFinite(order.location.lat) &&
    Number.isFinite(order.location.lng),
  );
  const { active, now } = useVisibleClock(hasLocation);
  const query = useQuery({
    queryKey: [
      "work-orders",
      order.id,
      "nearby-staff",
      order.location?.lat,
      order.location?.lng,
    ],
    queryFn: ({ signal }) => getNearbyStaff(order.id, signal),
    enabled: active,
    refetchInterval: active ? 10_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const rows = onlineStaff(query.data ?? [], now)
    .filter(
      (row) =>
        Number.isFinite(row.distanceM) &&
        row.distanceM >= 0 &&
        row.distanceM <= 5000,
    )
    .sort((a, b) => a.distanceM - b.distanceM || a.id - b.id);
  const km = new Intl.NumberFormat(language === "tr" ? "tr-TR" : "en-GB", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <section className="nearby-staff-card" aria-labelledby={heading}>
      <div className="nearby-staff-heading">
        <h2 id={heading}>{t("Yakındaki personel")}</h2>
        {hasLocation && (
          <Button
            size="small"
            disabled={!active || query.isFetching}
            onClick={() => void query.refetch()}
          >
            {t("Yenile")}
          </Button>
        )}
      </div>
      {!hasLocation ? (
        <p>{t("Yakındaki personeli görmek için iş emrine konum ekleyin.")}</p>
      ) : (
        <>
          <p className="nearby-staff-note">
            {t("5 km içindeki çevrimiçi personel · 10 saniyede bir yenilenir")}
          </p>
          {query.isError && (
            <Alert
              type="warning"
              showIcon
              title={t("Yakındaki personel yüklenemedi")}
              description={t(
                "Konumlar güncel olmayabilir. Yeniden bağlantı kurulunca otomatik yenilenir.",
              )}
            />
          )}
          {query.isPending ? (
            <Spin aria-label={t("Yakındaki personel yükleniyor")} />
          ) : rows.length ? (
            <ul className="nearby-staff-list">
              {rows.map((row) => (
                <li key={row.id}>
                  <span
                    className="staff-avatar"
                    aria-hidden
                    style={{ backgroundColor: staffColor(row, now) }}
                  >
                    {staffInitials(row.firstName, row.lastName)}
                  </span>
                  <span className="nearby-staff-person">
                    <strong>
                      {row.firstName} {row.lastName}
                    </strong>
                    <small>
                      {row.teamName ?? t("Ekipsiz")} ·{" "}
                      {t("{minutes} dk önce", {
                        minutes: minutesAgo(row.recordedAt, now),
                      })}
                    </small>
                  </span>
                  <span className="nearby-staff-distance">
                    {km.format(row.distanceM / 1000)} km
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            !query.isError && (
              <p>{t("5 km içinde çevrimiçi personel bulunamadı.")}</p>
            )
          )}
        </>
      )}
    </section>
  );
}
