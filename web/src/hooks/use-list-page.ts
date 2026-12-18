import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getTeamOptions } from "../api/team-options.api";
import { getTeams } from "../api/teams.api";
import { getWorkforceUsers } from "../api/workforce-users.api";
import { listWorkOrders } from "../work-orders/work-orders.api";
import type { TableState } from "./use-table-view";
import type { Filters } from "../work-orders/work-orders";

export function useTeamOptions() {
  return useQuery({
    queryKey: ["teams", "filter-options"],
    queryFn: ({ signal }) => getTeamOptions(signal),
    staleTime: 300_000,
  });
}

// Debounce only free text. Page numbers, choices and date ranges change immediately.
function usePageRequest(state: TableState) {
  const search = state.search.trim();
  const text = JSON.stringify([
    search,
    ...Object.entries(state.filters)
      .filter(([, v]) => v.text?.trim())
      .map(([k, v]) => [k, v.text?.trim()]),
  ]);
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    if (text === settled) return;
    const timer = window.setTimeout(() => setSettled(text), 400);
    return () => window.clearTimeout(timer);
  }, [text, settled]);
  return {
    enabled: text === settled,
    base: { page: state.page, limit: state.size, search: search || undefined },
    sort: { sort: state.sort?.key, direction: state.sort?.direction },
  };
}

function useDirectoryRequest(state: TableState, shiftDay?: string) {
  const { enabled, base, sort } = usePageRequest(state);
  const f = state.filters;
  const activity = (f.isActive ?? f.status)?.values;
  const params = {
    ...base,
    isActive: activity?.length === 1 ? activity[0] === "true" : undefined,
    table: JSON.stringify({
      ...sort,
      from: f.createdAt?.from,
      to: f.createdAt?.to,
      activity: activity?.length === 0 ? [] : undefined,
      ...(shiftDay
        ? {
            shiftDay,
            shiftPlan: f.shiftPlan?.values,
            teams: f.team?.values,
            fullName: f.fullName?.text,
            registration: f.registrationNumber?.text,
            phone: f.phone?.text,
          }
        : {
            names: f.name?.values,
            staffing: f.staffing?.values,
            description: f.description?.text,
            min: f.activeMembers?.min,
            max: f.activeMembers?.max,
          }),
    }),
  };
  return { enabled, params };
}
export function useTeamPage(state: TableState) {
  const { enabled, params } = useDirectoryRequest(state);
  return useQuery({
    queryKey: ["teams", "page", params],
    enabled,
    queryFn: ({ signal }) => getTeams(params, signal),
  });
}
export function usePeoplePage(state: TableState, shiftDay: string) {
  const { enabled, params } = useDirectoryRequest(state, shiftDay);
  return useQuery({
    queryKey: ["workforce-users", "list", "page", params],
    enabled,
    queryFn: ({ signal }) => getWorkforceUsers(params, signal),
  });
}

export function useWorkspaceOrders(
  state: TableState,
  api: Pick<Filters, "status" | "teamId" | "overdue" | "completedOn">,
) {
  const { enabled, base, sort } = usePageRequest(state);
  const f = state.filters;
  const params: Filters = {
    ...base,
    ...api,
    table: JSON.stringify({
      ...sort,
      from: f.dueAt?.from,
      to: f.dueAt?.to,
      orderText: f.order?.text,
      priorities: f.priority?.values,
      states: f.status?.values?.length === 0 ? [] : undefined,
      teams: api.teamId ? undefined : f.team?.values,
      deadlines: api.overdue ? undefined : f.deadline?.values,
    }),
  };
  return useQuery({
    queryKey: ["work-orders", "list", "page", params],
    queryFn: ({ signal }) => listWorkOrders(params, signal),
    enabled,
  });
}
