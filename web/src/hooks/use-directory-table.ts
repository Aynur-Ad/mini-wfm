import { useLocation, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import { validDay } from "../utils/dashboard-filters";
import type { TableState } from "./use-table-view";
import type { FieldFilter } from "../utils/table-view";

const teamKeys = ["name", "isActive", "staffing"];
const peopleKeys = ["status", "team", "shiftPlan"];

export function useDirectoryTable(kind: "teams" | "people") {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const people = kind === "people";
  const selects = people ? peopleKeys : teamKeys;
  const texts = people
    ? ["fullName", "registrationNumber", "phone"]
    : ["description"];
  const filters: Record<string, FieldFilter> = {};
  for (const key of selects) {
    const values = params.getAll(key);
    if (
      key === "staffing" &&
      values.some((v) => !["", "ready", "empty", "inactive"].includes(v))
    )
      continue;
    if (values.length) filters[key] = { values: values.filter(Boolean) };
  }
  for (const key of texts) {
    const text = params.get(key);
    if (text) filters[key] = { text };
  }
  const from = params.get("from"),
    to = params.get("to");
  if (validDay(from) || validDay(to))
    filters.createdAt = {
      from: validDay(from) ? from : undefined,
      to: validDay(to) ? to : undefined,
    };
  if (!people) {
    for (const key of ["min", "max"] as const) {
      const value = params.get(key);
      if (value && Number.isFinite(Number(value)))
        filters.activeMembers = {
          ...filters.activeMembers,
          [key]: Number(value),
        };
    }
  }
  const page = Number(params.get("page")),
    size = Number(params.get("limit"));
  const key = params.get("sort"),
    direction = params.get("direction");
  const sortable = people
    ? ["fullName", "registrationNumber", "team", "createdAt"]
    : ["name", "activeMembers", "createdAt"];
  const state: TableState = {
    filters,
    search: params.get("search") ?? "",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    size: [10, 20, 50].includes(size) ? size : 10,
    sort:
      key &&
      sortable.includes(key) &&
      (direction === "asc" || direction === "desc")
        ? { key, direction }
        : undefined,
  };
  const day = params.get("shiftDay");
  const shiftDay = validDay(day) ? day : dayjs().format("YYYY-MM-DD");
  function update(next: TableState, date = day) {
    const out = new URLSearchParams();
    if (people && validDay(date)) out.set("shiftDay", date);
    if (next.search) out.set("search", next.search);
    if (next.page > 1) out.set("page", String(next.page));
    if (next.size !== 10) out.set("limit", String(next.size));
    if (next.sort) {
      out.set("sort", next.sort.key);
      out.set("direction", next.sort.direction);
    }
    for (const k of selects) {
      const values = next.filters[k]?.values;
      if (values)
        for (const value of values.length ? values : [""]) out.append(k, value);
    }
    for (const k of texts) {
      const value = next.filters[k]?.text;
      if (value) out.set(k, value);
    }
    for (const k of ["from", "to"] as const) {
      const value = next.filters.createdAt?.[k];
      if (value) out.set(k, value);
    }
    for (const k of ["min", "max"] as const) {
      const value = next.filters.activeMembers?.[k];
      if (value !== undefined) out.set(k, String(value));
    }
    setParams(out, {
      replace: true,
      flushSync: next.search !== state.search,
      state: location.state,
    });
  }
  return { state, update, shiftDay };
}
