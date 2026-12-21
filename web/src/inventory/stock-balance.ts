import { useQuery } from "@tanstack/react-query";
import { inventoryApi, inventoryKey, type Stock } from "../api/inventory.api";
export function useStockBalance(
  id: number | undefined,
  enabled: boolean,
  search?: string,
) {
  return useQuery({
    queryKey: [...inventoryKey, "available-stock", id, search],
    queryFn: ({ signal }) => inventoryApi.balance(id!, signal, search),
    enabled: enabled && !!id,
  });
}
export function stockQuantity(
  rows: Stock[] | undefined,
  id: number | undefined,
) {
  if (!rows || !id) return undefined;
  return rows.find((row) => row.materialId === id)?.quantity ?? 0;
}
