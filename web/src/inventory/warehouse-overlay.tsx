import { useQuery } from "@tanstack/react-query";
import { LayersControl, LayerGroup, CircleMarker, Popup } from "react-leaflet";
import { Link } from "react-router-dom";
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
            <Popup>
              <strong>
                {w.code} · {w.name}
              </strong>
              <br />
              <Link to={"/inventory/warehouses/" + w.id}>Depo detayını aç</Link>
            </Popup>
          </CircleMarker>
        ))}
      </LayerGroup>
    </LayersControl.Overlay>
  );
}
