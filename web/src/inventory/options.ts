import { useQuery } from "@tanstack/react-query";
import { inventoryApi, inventoryKey } from "../api/inventory.api";
export function useInventoryOptions(
  enabled: { warehouses?: boolean; materials?: boolean } = {},
) {
  const warehouses = useQuery({
    queryKey: [...inventoryKey, "all-warehouses"],
    queryFn: ({ signal }) => inventoryApi.warehouses(signal),
    enabled: enabled.warehouses,
  });
  const materials = useQuery({
    queryKey: [...inventoryKey, "all-materials"],
    queryFn: ({ signal }) => inventoryApi.materials(signal),
    enabled: enabled.materials,
  });
  return { warehouses, materials };
}
