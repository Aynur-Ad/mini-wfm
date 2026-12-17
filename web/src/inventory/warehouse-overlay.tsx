import { useQuery } from "@tanstack/react-query";
import { CircleMarker, LayerGroup, LayersControl, Popup } from "react-leaflet";
import { inventoryApi } from "../api/inventory.api";
import { ReturnLink } from "../components/return-link";
import { useTranslation } from "../i18n/language";
import { fixedWarehouses, inventoryKey } from "./api";
import "./inventory.css";
export function WarehouseOverlay() {
  const t = useTranslation();
  const query = useQuery({
    queryKey: [...inventoryKey, "map-warehouses"],
    queryFn: ({ signal }) => inventoryApi.warehouses(signal, true),
  });
  return (
    <LayersControl.Overlay name={t("Depolar")}>
      <LayerGroup>
        {fixedWarehouses(query.data ?? []).map((w) => (
          <CircleMarker
            key={w.id}
            center={[w.location!.lat, w.location!.lng]}
            radius={9}
            pathOptions={{
              color: "#134E4A",
              fillColor: "#F2B84B",
              fillOpacity: 1,
            }}
          >
            <Popup className="inventory-map-popup">
              <strong className="inventory-map-name">
                {w.code} · {w.name}
              </strong>
              <br />
              <ReturnLink to={"/inventory/warehouses/" + w.id}>
                {t("Depo detayını aç")}
              </ReturnLink>
            </Popup>
          </CircleMarker>
        ))}
      </LayerGroup>
    </LayersControl.Overlay>
  );
}
