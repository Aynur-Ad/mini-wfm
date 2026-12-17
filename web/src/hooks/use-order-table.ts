import { useLocation, useSearchParams } from "react-router-dom";
import { dashboardOrderFilters, validDay } from "../utils/dashboard-filters";
import type { FieldFilter } from "../utils/table-view";
import { priorityLabels } from "../work-orders/work-orders";
import type { TableState } from "./use-table-view";

const selectKeys = ["status", "priority", "teamId", "deadline"] as const;

export function readOrderTable(params: URLSearchParams): TableState {
  const api = dashboardOrderFilters(params);
  const filters: Record<string, FieldFilter> = {};
  for (const key of selectKeys) {
    const values = params.getAll(key);
    if (!values.length) continue;
    const valid = values.filter((v) => {
      switch (key) {
        case "status":
          return api.status?.some((s) => s === v);
        case "priority":
          return Object.hasOwn(priorityLabels, v);
        case "teamId":
          return (
            v === "none" ||
            (/^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v)))
          );
        case "deadline":
          return ["overdue", "closed", "onTime"].includes(v);
      }
    });
    if (valid.length || values[0] === "")
      filters[key === "teamId" ? "team" : key] = {
        values: [...new Set(valid)],
      };
  }
  if (api.overdue) filters.deadline = { values: ["overdue"] };
  const from = params.get("dueFrom"),
    to = params.get("dueTo");
  if (validDay(from) || validDay(to))
    filters.dueAt = {
      from: validDay(from) ? from : undefined,
      to: validDay(to) ? to : undefined,
    };
  const text = params.get("order");
  if (text) filters.order = { text };
  const size = Number(params.get("limit")),
    page = Number(params.get("page"));
  const key = params.get("sort"),
    direction = params.get("direction");
  return {
    filters,
    search: params.get("search") ?? "",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    size: [10, 20, 50].includes(size) ? size : 10,
    sort:
      key &&
      ["order", "priority", "team", "dueAt"].includes(key) &&
      (direction === "asc" || direction === "desc")
        ? { key, direction }
        : undefined,
  };
}

export function orderTableParams(state: TableState, completedOn?: string) {
  const params = new URLSearchParams();
  const { filters, sort, search, page, size } = state;
  if (completedOn && filters.status?.values?.includes("COMPLETED"))
    params.set("completedOn", completedOn);
  for (const key of selectKeys) {
    const values = filters[key === "teamId" ? "team" : key]?.values;
    if (!values) continue;
    if (key === "deadline" && values.length === 1 && values[0] === "overdue")
      params.set("overdue", "true");
    else if (!values.length) params.set(key, "");
    else for (const value of values) params.append(key, value);
  }
  if (search) params.set("search", search);
  if (filters.order?.text) params.set("order", filters.order.text);
  if (filters.dueAt?.from) params.set("dueFrom", filters.dueAt.from);
  if (filters.dueAt?.to) params.set("dueTo", filters.dueAt.to);
  if (sort) {
    params.set("sort", sort.key);
    params.set("direction", sort.direction);
  }
  if (page > 1) params.set("page", String(page));
  if (size !== 10) params.set("limit", String(size));
  return params;
}

export function useOrderTable() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const state = readOrderTable(params);
  const api = dashboardOrderFilters(params);
  // The API accepts one team. Other selections use the table filter.
  if (
    params.getAll("teamId").length !== 1 ||
    !state.filters.team?.values?.length
  )
    delete api.teamId;
  const update = (next: TableState, keepDay = true) =>
    setParams(orderTableParams(next, keepDay ? api.completedOn : undefined), {
      replace: true,
      flushSync: next.search !== state.search,
      state: location.state,
    });
  function quickView(value: string) {
    const filters = { ...state.filters };
    delete filters.status;
    delete filters.deadline;
    if (value === "progress") filters.status = { values: ["IN_PROGRESS"] };
    if (value === "late") filters.deadline = { values: ["overdue"] };
    update({ ...state, filters, page: 1 }, false);
  }
  return { state, update, api, quickView };
}
