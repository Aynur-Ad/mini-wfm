import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet-draw";
import "leaflet-draw/dist/leaflet.draw.css";
import { Button, Space } from "antd";
import { useMap } from "react-leaflet";
import { BaseMap } from "../map/base-map";
import { ZonePolygons } from "./zone-polygons";
import type { TeamZone } from "../../api/zones.api";
import { polygonPositions } from "../../utils/zone-geometry";
import type { ZonePolygon } from "../../utils/zone-geometry";
import { useTranslation } from "../../i18n/language";
const ignoreDrawing = () => {};
const style: L.PathOptions = {
  color: "#134e4a",
  weight: 3,
  fillOpacity: 0.18,
  className: "editable-team-zone",
};
function Editing({
  value,
  disabled,
  onChange,
  onDrawingChange,
}: {
  value: ZonePolygon | null;
  disabled: boolean;
  onChange: (area: ZonePolygon | null) => void;
  onDrawingChange: (drawing: boolean) => void;
}) {
  const map = useMap(),
    t = useTranslation();
  const [mode, setMode] = useState<"idle" | "draw" | "edit">("idle");
  const [group] = useState(() => L.featureGroup());
  const polygon = useRef<L.Polygon | null>(null);
  const fitted = useRef(false);
  const change = useRef(onChange);
  const geometry = JSON.stringify(value);
  useEffect(() => {
    change.current = onChange;
  }, [onChange]);
  useEffect(() => {
    // Keep the live layer during vertex edits, otherwise dragging a handle would recreate it.
    const current = polygon.current?.toGeoJSON(6).geometry ?? null;
    if (JSON.stringify(current) !== geometry) {
      group.clearLayers();
      const area = JSON.parse(geometry) as ZonePolygon | null;
      polygon.current = area
        ? L.polygon(polygonPositions(area), style).addTo(group)
        : null;
    }
    if (!fitted.current) {
      if (polygon.current)
        map.fitBounds(polygon.current.getBounds(), {
          padding: [30, 30],
          maxZoom: 15,
          animate: false,
        });
      fitted.current = true;
    }
  }, [geometry, group, map]);
  useEffect(() => {
    const created = (event: L.LeafletEvent) => {
      const layer = (event as L.DrawEvents.Created).layer as L.Polygon;
      change.current(layer.toGeoJSON(6).geometry as ZonePolygon);
      setMode("idle");
      onDrawingChange(false);
    };
    const edited = () => {
      if (polygon.current)
        change.current(polygon.current.toGeoJSON(6).geometry as ZonePolygon);
    };
    const stopped = () => {
      setMode((current) => (current === "draw" ? "idle" : current));
      onDrawingChange(false);
    };
    map.on(L.Draw.Event.CREATED, created);
    map.on(L.Draw.Event.EDITVERTEX, edited);
    map.on(L.Draw.Event.DRAWSTOP, stopped);
    return () => {
      map.off(L.Draw.Event.CREATED, created);
      map.off(L.Draw.Event.EDITVERTEX, edited);
      map.off(L.Draw.Event.DRAWSTOP, stopped);
    };
  }, [map, onDrawingChange]);
  useEffect(() => {
    if (mode !== "draw" || disabled) return;
    Object.assign(L.drawLocal.draw.handlers.polygon.tooltip, {
      start: t("Haritada ilk köşeye tıklayın."),
      cont: t("Yeni köşe eklemek için tıklayın."),
      end: t("Tamamlamak için ilk köşeye tıklayın."),
    });
    L.drawLocal.draw.handlers.polyline.error = t("Çizgi kendini kesemez.");
    const handler = new L.Draw.Polygon(map as L.DrawMap, {
      allowIntersection: false,
      showArea: false,
      maxPoints: 499,
      shapeOptions: style,
    });
    handler.enable();
    return () => {
      handler.disable();
    };
  }, [disabled, map, mode, t]);
  useEffect(() => {
    if (mode !== "edit" || disabled || !polygon.current) return;
    // Use a handler for each ring so an existing Polygon's holes are preserved and editable too.
    const shape = polygon.current;
    // Upstream typings resolve Polyline to an edit handler instead of the Leaflet shape.
    const VertexEditor = L.Edit.PolyVerticesEdit as unknown as new (
      poly: L.Polygon,
      ring: L.LatLngExpression[],
    ) => L.Handler;
    const handlers = (shape.getLatLngs() as L.LatLng[][]).map(
      (ring) => new VertexEditor(shape, ring),
    );
    handlers.forEach((handler) => handler.enable());
    return () => {
      handlers.forEach((handler) => handler.disable());
    };
  }, [disabled, geometry, mode]);
  useEffect(() => {
    group.addTo(map);
    return () => {
      group.remove();
    };
  }, [group, map]);
  return (
    <div className="zone-draw-controls">
      <Space wrap>
        <Button
          disabled={disabled || mode === "edit"}
          onClick={() => {
            setMode(mode === "draw" ? "idle" : "draw");
            onDrawingChange(mode !== "draw");
          }}
        >
          {t(
            mode === "draw"
              ? "Çizimi iptal et"
              : value
                ? "Yeniden çiz"
                : "Bölge çiz",
          )}
        </Button>
        <Button
          disabled={disabled || !value || mode === "draw"}
          onClick={() => setMode(mode === "edit" ? "idle" : "edit")}
        >
          {t(
            mode === "edit" && value ? "Düzenlemeyi bitir" : "Köşeleri düzenle",
          )}
        </Button>
        <Button
          disabled={disabled || !value || mode === "draw"}
          onClick={() => {
            setMode("idle");
            onChange(null);
          }}
        >
          {t("Çizimi temizle")}
        </Button>
      </Space>
    </div>
  );
}
export function ZoneEditorMap({
  value,
  otherZones,
  canManage,
  disabled,
  onChange,
  onDrawingChange = ignoreDrawing,
}: {
  value: ZonePolygon | null;
  otherZones: TeamZone[];
  canManage: boolean;
  disabled: boolean;
  onChange: (area: ZonePolygon | null) => void;
  onDrawingChange?: (drawing: boolean) => void;
}) {
  return (
    <div className="zone-map">
      <BaseMap scrollWheelZoom={false}>
        <ZonePolygons zones={otherZones} muted />
        {canManage ? (
          <Editing
            value={value}
            disabled={disabled}
            onChange={onChange}
            onDrawingChange={onDrawingChange}
          />
        ) : (
          <ReadOnlyZone value={value} />
        )}
      </BaseMap>
    </div>
  );
}
function ReadOnlyZone({ value }: { value: ZonePolygon | null }) {
  const map = useMap();
  const geometry = JSON.stringify(value);
  useEffect(() => {
    const area = JSON.parse(geometry) as ZonePolygon | null;
    if (!area) return;
    const layer = L.polygon(polygonPositions(area), style).addTo(map);
    map.fitBounds(layer.getBounds(), {
      padding: [30, 30],
      maxZoom: 15,
      animate: false,
    });
    return () => {
      layer.remove();
    };
  }, [geometry, map]);
  return null;
}
