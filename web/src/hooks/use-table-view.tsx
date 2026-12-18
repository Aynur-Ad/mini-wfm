import { useEffect } from "react";
import { usePageState } from "../navigation/use-page-state";
import type { TableColumnsType } from "antd";
import { ColumnMenu } from "../components/column-menu";
import { filterRecords, isFiltered } from "../utils/table-view";
import type { FieldFilter, FieldSpec, TableSort } from "../utils/table-view";
import { useLanguage } from "../i18n/language";

export interface TableState {
  filters: Record<string, FieldFilter>;
  sort?: TableSort;
  search: string;
  page: number;
  size: number;
}

export function useTableView<T>(
  records: readonly T[],
  fields: FieldSpec<T>[],
  searchKeys: string[],
) {
  const [state, setState] = usePageState<TableState>("table", {
    filters: {},
    search: "",
    page: 1,
    size: 10,
  });
  return useTableModel(records, fields, searchKeys, state, setState);
}

export function useTableModel<T>(
  records: readonly T[],
  fields: FieldSpec<T>[],
  searchKeys: string[],
  state: TableState,
  setState: (change: (old: TableState) => TableState) => void,
  server?: { total: number | undefined },
) {
  const language = useLanguage();
  const { filters, sort, search, page, size } = state;
  const setPage = (value: number) =>
    setState((old) => ({ ...old, page: value }));
  const rows = server
    ? [...records]
    : filterRecords(
        records,
        fields,
        filters,
        sort,
        search,
        searchKeys,
        language,
      );
  const total = server ? server.total : rows.length;
  const current =
    total === undefined
      ? page
      : Math.min(page, Math.max(1, Math.ceil(total / size)));
  // If the last row on the last page was removed, request the new last page.
  useEffect(() => {
    if (server && current !== page)
      setState((old) => ({ ...old, page: current }));
  }, [current, page, server, setState]);
  function setFilter(key: string, value: FieldFilter) {
    setState((old) => ({
      ...old,
      filters: { ...old.filters, [key]: value },
      page: 1,
    }));
  }
  function clear() {
    setState((old) => ({
      ...old,
      filters: {},
      sort: undefined,
      search: "",
      page: 1,
    }));
  }
  function decorate(columns: TableColumnsType<T>): TableColumnsType<T> {
    return columns.map((column) => {
      const key = String(column.key),
        field = fields.find((f) => f.key === key),
        label = field?.label ?? String(column.title);
      if (!field) return column;
      const presentValues = new Set(
        records
          .map((row) => field.value(row))
          .filter((value) => value !== undefined && value !== null)
          .map(String),
      );
      if (server)
        field.options?.forEach(({ value }) => presentValues.add(value));
      const labels = new Map(
        field.options?.map((option) => [option.value, option.label]),
      );
      const options =
        field.kind === "select"
          ? [...presentValues]
              .map((value) => ({
                value,
                label: labels.get(value) ?? value,
                icon: field.optionIcon?.(value),
              }))
              .sort((a, b) =>
                a.label.localeCompare(b.label, language, { numeric: true }),
              )
          : undefined;
      return {
        ...column,
        title: (
          <ColumnMenu
            label={label}
            disabled={field?.disabled}
            kind={field?.kind}
            sortable={field.sortable !== false}
            options={options}
            filter={filters[key]}
            sort={sort?.key === key ? sort.direction : undefined}
            onFilter={(value) => setFilter(key, value)}
            onReset={() =>
              setState((old) => ({
                ...old,
                filters: { ...old.filters, [key]: {} },
                sort: old.sort?.key === key ? undefined : old.sort,
                page: 1,
              }))
            }
            onSort={(direction) => {
              setState((old) => ({
                ...old,
                sort: direction
                  ? { key, direction }
                  : old.sort?.key === key
                    ? undefined
                    : old.sort,
                page: 1,
              }));
            }}
          />
        ),
      };
    });
  }
  return {
    firstPage: () => setPage(1),
    rows,
    filters,
    search,
    setFilter,
    clear,
    decorate,
    filterCount: Object.values(filters).filter(isFiltered).length,
    active: Boolean(search || sort || Object.values(filters).some(isFiltered)),
    setSearch: (value: string) => {
      setState((old) => ({ ...old, search: value, page: 1 }));
    },
    pagination: {
      current,
      pageSize: size,
      total: total ?? 0,
      showSizeChanger: true,
      pageSizeOptions: [10, 20, 50],
      onChange: (next: number, limit: number) => {
        setState((old) => ({
          ...old,
          page: limit === old.size ? next : 1,
          size: limit,
        }));
      },
    },
  };
}
