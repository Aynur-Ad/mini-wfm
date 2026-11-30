import { useState } from "react";
import type { TableColumnsType } from "antd";
import { ColumnMenu } from "../components/column-menu";
import { filterRecords, isFiltered } from "../utils/table-view";
import type { FieldFilter, FieldSpec, TableSort } from "../utils/table-view";
import { useLanguage } from "../i18n/language";

export function useTableView<T>(
  records: readonly T[],
  fields: FieldSpec<T>[],
  searchKeys: string[],
) {
  const language = useLanguage();
  const [filters, setFilters] = useState<Record<string, FieldFilter>>({});
  const [sort, setSort] = useState<TableSort>();
  const [search, changeSearch] = useState("");
  const [page, setPage] = useState(1),
    [size, setSize] = useState(10);
  const rows = filterRecords(
    records,
    fields,
    filters,
    sort,
    search,
    searchKeys,
    language,
  );
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / size)));
  function setFilter(key: string, value: FieldFilter) {
    setFilters((old) => ({ ...old, [key]: value }));
    setPage(1);
  }
  function clear() {
    setFilters({});
    setSort(undefined);
    changeSearch("");
    setPage(1);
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
      const labels = new Map(
        field.options?.map((option) => [option.value, option.label]),
      );
      const options =
        field.kind === "select"
          ? [...presentValues]
              .map((value) => ({ value, label: labels.get(value) ?? value }))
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
            onSort={(direction) => {
              setSort((old) =>
                direction
                  ? { key, direction }
                  : old?.key === key
                    ? undefined
                    : old,
              );
              setPage(1);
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
    active: Boolean(search || sort || Object.values(filters).some(isFiltered)),
    setSearch: (value: string) => {
      changeSearch(value);
      setPage(1);
    },
    pagination: {
      current,
      pageSize: size,
      total: rows.length,
      showSizeChanger: true,
      pageSizeOptions: [10, 20, 50, 100],
      onChange: (next: number, limit: number) => {
        setPage(limit === size ? next : 1);
        setSize(limit);
      },
    },
  };
}
