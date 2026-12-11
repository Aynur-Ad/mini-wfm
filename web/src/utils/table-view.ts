import dayjs from "dayjs";

export interface FieldFilter {
  text?: string;
  values?: string[];
  from?: string;
  to?: string;
  min?: number;
  max?: number;
}
export interface FieldSpec<T> {
  key: string;
  label: string;
  kind: "text" | "select" | "date" | "number";
  value: (row: T) => string | number | null | undefined;
  sortable?: boolean;
  sortValue?: (row: T) => string | number | null | undefined;
  disabled?: boolean;
  options?: { value: string; label: string }[];
  optionIcon?: (value: string) => string | undefined;
}
export interface TableSort {
  key: string;
  direction: "asc" | "desc";
}
export function isFiltered(filter?: FieldFilter) {
  return Boolean(
    filter &&
    (filter.text?.trim() ||
      filter.values !== undefined ||
      filter.from ||
      filter.to ||
      filter.min !== undefined ||
      filter.max !== undefined),
  );
}
export function filterRecords<T>(
  rows: readonly T[],
  fields: FieldSpec<T>[],
  filters: Record<string, FieldFilter>,
  sort: TableSort | undefined,
  search: string,
  searchKeys: string[],
  language: string,
) {
  const normalize = (value: string) => value.toLocaleLowerCase(language);
  const term = normalize(search.trim());
  const searchable = fields.filter((field) => searchKeys.includes(field.key));
  const matches = rows.filter((row) => {
    if (
      term &&
      !searchable.some((f) =>
        normalize(String(f.value(row) ?? "")).includes(term),
      )
    )
      return false;
    return fields.every((field) => {
      const filter = filters[field.key] ?? {};
      if (!isFiltered(filter)) return true;
      const value = field.value(row);
      if (value === null || value === undefined) return false;
      if (
        filter.text &&
        !normalize(String(value)).includes(normalize(filter.text.trim()))
      )
        return false;
      if (filter.values !== undefined && !filter.values.includes(String(value)))
        return false;
      if (
        filter.from &&
        (!dayjs(value).isValid() ||
          dayjs(value).valueOf() < dayjs(filter.from).startOf("day").valueOf())
      )
        return false;
      if (
        filter.to &&
        (!dayjs(value).isValid() ||
          dayjs(value).valueOf() > dayjs(filter.to).endOf("day").valueOf())
      )
        return false;
      return (
        (filter.min === undefined || Number(value) >= filter.min) &&
        (filter.max === undefined || Number(value) <= filter.max)
      );
    });
  });
  const field = fields.find((f) => f.key === sort?.key);
  if (!sort || !field || field.sortable === false) return matches;
  return matches.sort((a, b) => {
    const rawA = (field.sortValue ?? field.value)(a),
      rawB = (field.sortValue ?? field.value)(b);
    if (rawA === null || rawA === undefined)
      return rawB === null || rawB === undefined ? 0 : 1;
    if (rawB === null || rawB === undefined) return -1;
    const left = field.kind === "date" ? Date.parse(String(rawA)) : rawA;
    const right = field.kind === "date" ? Date.parse(String(rawB)) : rawB;
    const result =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), language, {
            numeric: true,
            sensitivity: "base",
          });
    return sort.direction === "asc" ? result : -result;
  });
}
