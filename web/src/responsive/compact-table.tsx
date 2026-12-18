import { isValidElement, useState } from "react";
import { Button, Table } from "antd";
import type { TableProps } from "antd";
import { FilterOutlined, DownOutlined, UpOutlined } from "@ant-design/icons";
import { useLanguage } from "../i18n/language";
import { useNarrow } from "./use-narrow";
import { ColumnMenu } from "../components/column-menu";

export function FilterToggle({ count = 0 }: { count?: number }) {
  const [open, setOpen] = useState(false);
  const en = useLanguage() === "en";
  const narrow = useNarrow();
  if (!narrow) return null;
  return (
    <Button
      className="compact-filter-toggle"
      aria-expanded={open}
      onClick={() => setOpen(!open)}
      icon={<FilterOutlined aria-hidden />}
    >
      {en ? "Filters" : "Filtreler"}
      {count > 0 ? " (" + count + ")" : ""}
      {open ? <UpOutlined aria-hidden /> : <DownOutlined aria-hidden />}
    </Button>
  );
}

// Reuse Ant's row rendering, IDs, sorting, pagination and selection at both widths.
export function CompactTable<T extends object>(
  props: TableProps<T> & { selectionLabel?: string; embedded?: boolean },
) {
  const narrow = useNarrow(),
    en = useLanguage() === "en";
  const { columns = [], selectionLabel, embedded, ...rest } = props;
  if (!narrow && !embedded) return <Table<T> {...rest} columns={columns} />;
  const menuColumns = columns.filter(
    (c) => isValidElement(c.title) && c.title.type === ColumnMenu,
  );
  const action = columns.find(
    (c) => c.fixed === "right" && isValidElement(c.title),
  );
  const sorting = columns.some((c) => "sorter" in c && c.sorter);
  const mobile = columns.map((c, i) => {
    const label =
      typeof c.title === "string"
        ? c.title
        : isValidElement<{ label?: string }>(c.title)
          ? c.title.props.label
          : undefined;
    return {
      ...c,
      width: undefined,
      fixed: undefined,
      ellipsis: false,
      align: "left" as const,
      onCell: (row: T, index?: number) => ({
        ...c.onCell?.(row, index),
        className:
          c === action
            ? "compact-choice"
            : i === 0
              ? "compact-identity"
              : "compact-value",
        "data-label": c === action ? (en ? "Select" : "Seç") : label,
      }),
    };
  });
  return (
    <div className="compact-list">
      {menuColumns.length > 0 && (
        <details className="compact-columns">
          <summary>
            {en ? "Column filters and sorting" : "Sütun filtreleri ve sıralama"}
          </summary>
          <div>
            {menuColumns.map((c, i) => (
              <div key={String(c.key ?? i)}>
                {typeof c.title !== "function" && c.title}
              </div>
            ))}
          </div>
        </details>
      )}
      {action && (
        <div className="compact-actions">
          <span aria-live="polite">
            {selectionLabel || (en ? "Select a record" : "Kayıt seçin")}
          </span>
          {typeof action.title !== "function" && action.title}
        </div>
      )}
      <Table<T>
        {...rest}
        columns={mobile}
        scroll={undefined}
        showHeader={sorting}
        tableLayout="auto"
        pagination={
          rest.pagination
            ? { ...rest.pagination, showLessItems: true, size: "small" }
            : rest.pagination
        }
      />
    </div>
  );
}
