import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getWorkOrderMap } from "../api/work-order-map";
import { mapArea } from "../components/map/map-bounds";
import type { MapBounds } from "../components/map/map-bounds";

export const MAP_DEBOUNCE_MS = 300;
export const workOrderMapKey = (bbox: string | null) =>
  ["work-orders", "map", bbox] as const;

export function useWorkOrderMap(bounds: MapBounds | null) {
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
    queryKey: workOrderMapKey(settledBbox),
    queryFn: ({ signal }) => getWorkOrderMap(settledBbox!, signal),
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
    isDebouncing: bbox !== null && bbox !== settledBbox,
  };
}
