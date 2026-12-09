import { useQuery } from "@tanstack/react-query";
import { allZonesKey, getZones } from "../api/zones.api";
export function useZones() {
  return useQuery({
    queryKey: allZonesKey,
    queryFn: ({ signal }) => getZones(signal),
  });
}
