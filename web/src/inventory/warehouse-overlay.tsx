import { useQuery } from "@tanstack/react-query";
import { LayersControl, LayerGroup, CircleMarker, Popup } from "react-leaflet";
import "./inventory.css";
import { ReturnLink } from "../components/return-link";
import { all, inventoryKey, fixedWarehouses } from "./api";
import type { Warehouse } from "./api";
export function WarehouseOverlay() {
  const query = useQuery({
    queryKey: [...inventoryKey, "map-warehouses"],
    queryFn: () => all<Warehouse>("/warehouses", { active: true }),
  });
  return (
    <LayersControl.Overlay name="Depolar">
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
                Depo detayını aç
              </ReturnLink>
            </Popup>
          </CircleMarker>
        ))}
      </LayerGroup>
    </LayersControl.Overlay>
  );
}
