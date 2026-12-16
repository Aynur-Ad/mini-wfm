import { useQuery } from "@tanstack/react-query";
import { all, inventoryKey } from "./api";
import type { Warehouse, Material } from "./api";
export function useInventoryOptions() {
  const warehouses = useQuery({
      queryKey: [...inventoryKey, "all-warehouses"],
      queryFn: () => all<Warehouse>("/warehouses"),
    }),
    materials = useQuery({
      queryKey: [...inventoryKey, "all-materials"],
      queryFn: () => all<Material>("/materials"),
    });
  return { warehouses, materials };
}
