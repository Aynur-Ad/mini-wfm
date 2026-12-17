import { MapZonesLayer } from "../../components/zones/map-zones-layer";
import { allowedTransitions } from "../../work-orders/work-orders";
import { useSession } from "../../auth/use-session";
import { MapAssignmentModal } from "../../components/map/map-assignment-modal";
import { Link, useSearchParams } from "react-router-dom";
import { readMapFocus } from "../../components/map/map-focus";
import { MapFocusMarker } from "../../components/map/map-focus-marker";
import { MapFilters } from "./map-filters";
import { useMapFilters } from "../../hooks/use-map-filters";
import { useWorkspaceTeams } from "../../hooks/use-workspace-records";
import { WorkOrderLayer } from "../../components/map/work-order-layer";
import { MapLegend } from "../../components/map/map-legend";
import { useEffect, useId, useState } from "react";
import { Alert, Button, Spin, Popover } from "antd";
import { useMap } from "react-leaflet";
import {
  EnvironmentOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  FilterOutlined,
  ReloadOutlined,
  UpOutlined,
  DownOutlined,
} from "@ant-design/icons";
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

function MapControls({ compact }: { compact: boolean }) {
  const map = useMap();
  const t = useTranslation();
  return (
    <div className="map-home-control">
      <Link
        aria-label={t("Ana sayfaya dön")}
        title={t("Ana sayfaya dön")}
        className="map-dashboard-link"
        to="/dashboard"
      >
        <HomeOutlined aria-hidden /> {!compact && t("Ana sayfaya dön")}
      </Link>
      <Button
        icon={<EnvironmentOutlined aria-hidden />}
        aria-label={t("İstanbul'a dön")}
        title={t("İstanbul'a dön")}
        onClick={() => map.setView(ISTANBUL_CENTER, ISTANBUL_ZOOM)}
      >
        {!compact && t("İstanbul'a dön")}
      </Button>
      {compact && (
        <Popover
          trigger="click"
          placement="bottomRight"
          content={
            <div className="compact-map-key">
              <MapLegend />
            </div>
          }
        >
          <Button
            aria-label={t("Harita açıklaması")}
            icon={<InfoCircleOutlined aria-hidden />}
          />
        </Popover>
      )}
    </div>
  );
}

function MapFocus({ lat, lng }: { lat?: number; lng?: number }) {
  const map = useMap();
  useEffect(() => {
    if (lat !== undefined && lng !== undefined)
      map.setView([lat, lng], 16, { animate: false });
  }, [map, lat, lng]);
  return null;
}

export function MapPage() {
  const t = useTranslation();
  const { account } = useSession();
  const canAssign = allowedTransitions("OPEN", account.data?.role).includes(
    "ASSIGNED",
  );
  const [assigning, setAssigning] = useState<number | null>(null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width: 900px), (max-height: 540px)").matches,
  );
  const [collapsed, setCollapsed] = useState(compact);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 900px), (max-height: 540px)");
    const resize = () => {
      setCompact(media.matches);
      setCollapsed(media.matches);
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const filterId = useId();
  const [searchParams] = useSearchParams();
  const focus = readMapFocus(searchParams);
  const { filters, setFilters, resetFilters } = useMapFilters();
  const teams = useWorkspaceTeams();
  const query = useWorkOrderMap(bounds, filters);
  const tooMany =
    query.area.kind === "too-large" || query.data?.truncated === true;
  const waiting =
    query.isDebouncing || query.isFetching || query.area.kind === "pending";
  return (
    <section className="work-order-map-page" aria-label={t("Harita")}>
      <BaseMap
        onBounds={setBounds}
        center={focus ? [focus.lat, focus.lng] : undefined}
        zoom={focus ? 16 : undefined}
      >
        <MapFocus lat={focus?.lat} lng={focus?.lng} />
        <MapControls compact={compact} />
        <MapZonesLayer compact={compact} teamId={filters.teamId} />
        <WorkOrderLayer
          items={query.layerData?.items ?? []}
          teams={teams.data ?? []}
          onAssign={canAssign ? (item) => setAssigning(item.id) : undefined}
        />
        {focus && <MapFocusMarker lat={focus.lat} lng={focus.lng} />}
      </BaseMap>
      {!compact && <MapLegend />}
      {assigning !== null && canAssign && (
        <MapAssignmentModal
          key={assigning}
          orderId={assigning}
          onClose={() => setAssigning(null)}
        />
      )}
      <div
        className={
          collapsed ? "map-information is-collapsed" : "map-information"
        }
      >
        <div className="map-information-heading">
          <h1>
            <EnvironmentOutlined aria-hidden /> {t("Harita")}
          </h1>
          <div className="map-information-actions">
            <Button
              size="small"
              icon={<ReloadOutlined aria-hidden />}
              disabled={query.area.kind !== "ready" || waiting}
              onClick={() => void query.refetch()}
            >
              {t("Yenile")}
            </Button>
            {collapsed && Object.keys(filters).length > 0 && (
              <Button size="small" onClick={resetFilters}>
                {t("Temizle")}
              </Button>
            )}
            <Button
              size="small"
              icon={
                collapsed ? (
                  compact ? (
                    <FilterOutlined aria-hidden />
                  ) : (
                    <DownOutlined aria-hidden />
                  )
                ) : (
                  <UpOutlined aria-hidden />
                )
              }
              aria-label={t(
                collapsed
                  ? "Harita filtrelerini genişlet"
                  : "Harita filtrelerini daralt",
              )}
              title={t(
                collapsed
                  ? "Harita filtrelerini genişlet"
                  : "Harita filtrelerini daralt",
              )}
              aria-expanded={!collapsed}
              aria-controls={filterId}
              onClick={() => setCollapsed((value) => !value)}
            >
              {compact && collapsed && Object.keys(filters).length
                ? Object.keys(filters).length
                : null}
            </Button>
          </div>
        </div>
        <div id={filterId} hidden={collapsed}>
          <MapFilters
            filters={filters}
            teams={teams.data ?? []}
            loading={teams.isPending}
            onChange={setFilters}
            onReset={resetFilters}
          />
        </div>
        {teams.isError && (
          <Alert
            type="warning"
            showIcon
            title={t("Ekipler yüklenemedi")}
            action={
              <Button size="small" onClick={() => void teams.refetch()}>
                {t("Yenile")}
              </Button>
            }
          />
        )}
        <div aria-live="polite">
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
      </div>
    </section>
  );
}
