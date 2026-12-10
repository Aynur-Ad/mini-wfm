import type { Filters, Status } from "../work-orders/work-orders";
import { statusLabels } from "../work-orders/work-orders";
export function validDay(date: string | null): date is string {
  return (
    !!date &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}
export function dashboardOrderFilters(
  params: URLSearchParams,
): Pick<Filters, "status" | "teamId" | "overdue" | "completedOn"> {
  const result: Pick<Filters, "status" | "teamId" | "overdue" | "completedOn"> =
    {};
  const statuses = params
    .getAll("status")
    .filter((value): value is Status => Object.hasOwn(statusLabels, value));
  if (statuses.length) result.status = [...new Set(statuses)];
  const team = Number(params.get("teamId"));
  if (Number.isSafeInteger(team) && team > 0) result.teamId = team;
  if (params.get("overdue") === "true") result.overdue = true;
  const date = params.get("completedOn");
  if (validDay(date)) result.completedOn = date;
  return result;
}
