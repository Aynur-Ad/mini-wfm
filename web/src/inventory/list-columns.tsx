import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ColumnMenu } from "../components/column-menu";
import { useTranslation } from "../i18n/language";
import { validDay } from "../utils/dashboard-filters";
import {
  isFiltered,
  type FieldFilter,
  type TableSort,
} from "../utils/table-view";
import { useInventoryLabels } from "./labels";

export function useInventoryColumns(
  list: "warehouses" | "materials" | "stock" | "movements",
) {
  const t = useTranslation();
  const { unitLabels, typeLabels } = useInventoryLabels();
  const statusOptions = { true: t("Aktif"), false: t("Pasif") };
  const stockOptions = { true: t("Stok mevcut"), false: t("Tükendi") };
  const moveOptions = {
    IN: t("Stok girişi"),
    OUT: t("Stok çıkışı"),
    TRANSFER: t("Transfer"),
    CONSUME: t("İş emrinde kullanım"),
  };
  const materialOptions = {
    ...unitLabels,
    ...Object.fromEntries(
      Object.entries(unitLabels).map(([key, label]) => [
        key + "-KIT",
        label + " · Kit",
      ]),
    ),
  };
  type Kind = "text" | "number" | "date" | Record<string, string>;
  const fields: Record<string, Record<string, Kind>> = {
    warehouses: {
      code: "text",
      name: "text",
      kind: typeLabels,
      active: statusOptions,
    },
    materials: {
      code: "text",
      name: "text",
      kind: materialOptions,
      active: statusOptions,
    },
    stock: {
      material: "text",
      quantity: "number",
      unit: unitLabels,
      availability: stockOptions,
    },
    movements: {
      createdAt: "date",
      type: moveOptions,
      material: "text",
      source: "text",
      target: "text",
      quantity: "number",
      actor: "text",
      order: "text",
      note: "text",
    },
  };

  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const schema = fields[list];
  const filters: Record<string, FieldFilter> = {};
  const key = params.get("sort"),
    direction = params.get("direction");
  const sort: TableSort | undefined =
    key &&
    Object.hasOwn(schema, key) &&
    (direction === "asc" || direction === "desc")
      ? { key, direction }
      : undefined;
  for (const [k, kind] of Object.entries(schema)) {
    const prefix = "col." + k;
    const filter: FieldFilter = {};
    if (kind === "text") filter.text = params.get(prefix) ?? undefined;
    else if (kind === "number") {
      for (const bound of ["min", "max"] as const) {
        const value = params.get(prefix + "." + bound);
        if (value && Number.isFinite(Number(value)))
          filter[bound] = Number(value);
      }
    } else if (kind === "date") {
      for (const bound of ["from", "to"] as const) {
        const value = params.get(bound);
        if (validDay(value)) filter[bound] = value;
      }
    } else {
      const values = params.getAll(prefix);
      if (values.length)
        filter.values = values.filter((v) => Object.hasOwn(kind, v));
    }
    if (isFiltered(filter)) filters[k] = filter;
  }
  // Movement dates are already sent by the toolbar as from/to.
  const queryFilters = { ...filters };
  delete queryFilters.createdAt;
  const table =
    sort || Object.keys(queryFilters).length
      ? JSON.stringify({ filters: queryFilters, sort })
      : undefined;
  const text = JSON.stringify(
    Object.entries(filters).filter(([, f]) => f.text),
  );
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    if (settled === text) return;
    const timer = setTimeout(() => setSettled(text), 400);
    return () => clearTimeout(timer);
  }, [settled, text]);
  function title(k: string, label: string) {
    const kind = schema[k],
      prefix = "col." + k;
    const single = k === "active" || k === "type" ? params.get(k) : null;
    function update(
      f?: FieldFilter,
      order?: TableSort["direction"],
      reset = false,
    ) {
      const next = new URLSearchParams(params);
      next.delete("page");
      if (f) {
        for (const key of [prefix, prefix + ".min", prefix + ".max"])
          next.delete(key);
        if (k === "active" || k === "type") next.delete(k);
        if (f.text) next.set(prefix, f.text);
        if (f.values) {
          if ((k === "active" || k === "type") && f.values.length === 1)
            next.set(k, f.values[0]);
          else
            for (const v of f.values.length ? f.values : [""])
              next.append(prefix, v);
        }
        for (const key of ["min", "max"] as const)
          if (f[key] !== undefined)
            next.set(prefix + "." + key, String(f[key]));
        if (kind === "date")
          for (const key of ["from", "to"] as const) {
            next.delete(key);
            if (f[key]) next.set(key, f[key]);
          }
      }
      if (order) {
        next.set("sort", k);
        next.set("direction", order);
      } else if ((reset || !f) && sort?.key === k) {
        next.delete("sort");
        next.delete("direction");
      }
      setParams(next, {
        replace: true,
        state: location.state,
        flushSync: kind === "text",
      });
    }
    return (
      <ColumnMenu
        label={label}
        kind={typeof kind === "string" ? kind : "select"}
        options={
          typeof kind === "object"
            ? Object.entries(kind).map(([value, label]) => ({ value, label }))
            : undefined
        }
        filter={single ? { values: [single] } : filters[k]}
        sort={sort?.key === k ? sort.direction : undefined}
        onSort={(dir) => update(undefined, dir)}
        onFilter={(f) => update(f)}
        onReset={() => update({}, undefined, true)}
      />
    );
  }
  return {
    title,
    filterCount: Object.keys(filters).length,
    enabled: settled === text,
    params: table ? { table } : {},
  };
}
