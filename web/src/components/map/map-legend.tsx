import { PriorityLabel } from "../../work-orders/order-ui";
import { useTranslation } from "../../i18n/language";

export function MapLegend() {
  const t = useTranslation();
  return (
    <aside className="map-legend" aria-label={t("Harita açıklaması")}>
      <strong>{t("Öncelik")}</strong>
      <div>
        {(["URGENT", "HIGH", "MEDIUM", "LOW"] as const).map((priority) => (
          <PriorityLabel key={priority} priority={priority} />
        ))}
      </div>
      <span className="map-overdue-legend">
        <i aria-hidden />
        {t("Kırmızı halka: gecikmiş iş emri")}
      </span>
    </aside>
  );
}
