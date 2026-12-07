import { useSearchParams } from "react-router-dom";
import { readMapFilters, writeMapFilters } from "../utils/map-filters";
import type { WorkOrderMapFilters } from "../api/work-order-map";

export function useMapFilters() {
  const [params, setParams] = useSearchParams();
  const filters = readMapFilters(params);
  return {
    filters,
    setFilters: (next: WorkOrderMapFilters) =>
      setParams((current) => writeMapFilters(current, next)),
    resetFilters: () => setParams((current) => writeMapFilters(current, {})),
  };
}
