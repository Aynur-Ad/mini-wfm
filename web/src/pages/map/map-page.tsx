import { useState } from "react";
import { Alert, Button, Spin } from "antd";
import { useMap } from "react-leaflet";
import { EnvironmentOutlined, ReloadOutlined } from "@ant-design/icons";
import { BaseMap } from "../../components/map/base-map";
import {
  ISTANBUL_CENTER,
  ISTANBUL_ZOOM,
} from "../../components/map/map-config";
import type { MapBounds } from "../../components/map/map-bounds";
import { useWorkOrderMap } from "../../hooks/use-work-order-map";
import { useTranslation } from "../../i18n/language";
import { apiErrorMessage } from "../../api/http";
import "./map.css";

function IstanbulControl() {
  const map = useMap();
  const t = useTranslation();
  return (
    <div className="map-home-control">
      <Button
        icon={<EnvironmentOutlined aria-hidden />}
        onClick={() => map.setView(ISTANBUL_CENTER, ISTANBUL_ZOOM)}
      >
        {t("İstanbul'a dön")}
      </Button>
    </div>
  );
}

export function MapPage() {
  const t = useTranslation();
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const query = useWorkOrderMap(bounds);
  const tooMany =
    query.area.kind === "too-large" || query.data?.truncated === true;
  const waiting =
    query.isDebouncing || query.isFetching || query.area.kind === "pending";
  return (
    <section className="work-order-map-page" aria-label={t("Harita")}>
      <BaseMap onBounds={setBounds}>
        <IstanbulControl />
      </BaseMap>
      <div className="map-information" aria-live="polite">
        <div className="map-information-heading">
          <h1>
            <EnvironmentOutlined aria-hidden /> {t("Harita")}
          </h1>
          <Button
            size="small"
            icon={<ReloadOutlined aria-hidden />}
            disabled={query.area.kind !== "ready" || waiting}
            onClick={() => void query.refetch()}
          >
            {t("Yenile")}
          </Button>
        </div>
        {tooMany ? (
          <Alert
            type="warning"
            showIcon
            title={t("Bu alanda çok fazla iş emri var, yakınlaştırın")}
          />
        ) : query.area.kind === "outside" ? (
          <Alert
            type="info"
            showIcon
            title={t(
              "İş emirleri yalnızca Türkiye sınırları içinde sorgulanabilir.",
            )}
          />
        ) : query.isError && !query.isDebouncing ? (
          <Alert
            type="error"
            showIcon
            title={t("Harita verileri yüklenemedi")}
            description={apiErrorMessage(query.error)}
          />
        ) : waiting ? (
          <div className="map-load-status" role="status">
            <Spin size="small" /> {t("Görünen alan yükleniyor…")}
          </div>
        ) : query.data ? (
          <p role="status">
            {query.data.items.length === 0
              ? t("Bu alanda konumlu iş emri bulunamadı.")
              : t("Görünen alanda {count} konumlu iş emri", {
                  count: query.data.items.length,
                })}
          </p>
        ) : null}
      </div>
    </section>
  );
}
