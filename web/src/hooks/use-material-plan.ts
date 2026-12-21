import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getMaterialPlan, saveMaterialPlan } from "../api/material-plan.api";
import type { PlanUpdate } from "../api/material-plan.api";
import { inventoryKey } from "../inventory/api";

export function useMaterialPlan(id: number) {
  const client = useQueryClient();
  const plan = useQuery({
    queryKey: [...inventoryKey, "order", id, "plan"],
    queryFn: ({ signal }) => getMaterialPlan(id, signal),
  });
  const save = useMutation({
    mutationFn: (update: PlanUpdate) => saveMaterialPlan(id, update),
    onSuccess: () => client.invalidateQueries({ queryKey: inventoryKey }),
  });
  return { plan, save };
}
