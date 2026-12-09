import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { WorkOrderMapResponse } from "../api/work-order-map";
import { getWorkOrderMap } from "../api/work-order-map";
import { mapArea } from "../components/map/map-bounds";
import type { MapBounds } from "../components/map/map-bounds";
import type { WorkOrderMapFilters } from "../api/work-order-map";
import { normalizedMapFilters } from "../utils/map-filters";

// Also sanitize previously cached responses, so pins and visible counts obey the same rule.
function visibleOrders(data: WorkOrderMapResponse): WorkOrderMapResponse {
  return {
    ...data,
    items: data.items.filter((item) => item.status !== "CANCELLED"),
  };
}

export const MAP_DEBOUNCE_MS = 300;
export const workOrderMapKey = (
  bbox: string | null,
  filters: WorkOrderMapFilters = {},
) => ["work-orders", "map", bbox, normalizedMapFilters(filters)] as const;

export function useWorkOrderMap(
  bounds: MapBounds | null,
  filters: WorkOrderMapFilters = {},
) {
  const area = mapArea(bounds);
  const bbox = area.kind === "ready" ? area.bbox : null;
  const [settledBbox, setSettledBbox] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setSettledBbox(bbox),
      MAP_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [bbox]);

  const query = useQuery({
    select: visibleOrders,
    queryKey: workOrderMapKey(settledBbox, filters),
    queryFn: ({ signal }) =>
      getWorkOrderMap(settledBbox!, signal, normalizedMapFilters(filters)),
    enabled: bbox !== null && bbox === settledBbox,
    // Aynı alana dönüşte ağ isteği yok. Oturum kapanınca ortak client temizlenir.
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });

  return {
    ...query,
    area,
    // Yeni alana ait yanıt gelmeden eski alanın sayılarını gösterme.
    data: bbox && bbox === settledBbox ? query.data : undefined,
    // Hareket sırasında pinler yerinde kalır; filtre değişimi ayrı sorgu olduğu için eski filtrelerin pinleri gösterilmez.
    layerData:
      area.kind === "outside" || area.kind === "too-large"
        ? undefined
        : query.data,
    isDebouncing: bbox !== null && bbox !== settledBbox,
  };
}
