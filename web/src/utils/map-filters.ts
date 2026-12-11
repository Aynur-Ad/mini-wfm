import type { WorkOrderMapFilters } from "../api/work-order-map";
import { priorityLabels, statusLabels } from "../work-orders/work-orders";
import type { Priority, Status } from "../work-orders/work-orders";

export const mapStatuses: Status[] = (Object.keys(statusLabels) as Status[]).filter(
  (status) => status !== "CANCELLED",
);

const filterKeys = ["status", "priority", "teamId", "overdue"];

export function readMapFilters(params: URLSearchParams): WorkOrderMapFilters {
  const status = mapStatuses.filter((value) =>
    params.getAll("status").includes(value),
  );
  const priority = params.get("priority");
  const team = params.get("teamId");
  return {
    ...(status.length > 0 && { status }),
    ...(priority &&
      Object.hasOwn(priorityLabels, priority) && {
        priority: priority as Priority,
      }),
    ...(team &&
      /^[1-9]\d*$/.test(team) &&
      Number.isSafeInteger(Number(team)) && { teamId: Number(team) }),
    ...(params.get("overdue") === "true" && { overdue: true }),
  };
}

export function writeMapFilters(
  current: URLSearchParams,
  filters: WorkOrderMapFilters,
) {
  const params = new URLSearchParams(current);
  filterKeys.forEach((key) => params.delete(key));
  filters.status
    ?.filter((status) => mapStatuses.includes(status))
    .forEach((status) => params.append("status", status));
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.teamId) params.set("teamId", String(filters.teamId));
  if (filters.overdue) params.set("overdue", "true");
  return params;
}

// Sırası farklı ama aynı anlama gelen filtreler aynı önbellek kaydını kullanır.
export function normalizedMapFilters(filters: WorkOrderMapFilters) {
  return readMapFilters(writeMapFilters(new URLSearchParams(), filters));
}
