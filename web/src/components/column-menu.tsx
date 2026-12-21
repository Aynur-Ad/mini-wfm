import { MenuPopover } from "../responsive/menu-popover";
import { useState, useId } from "react";
import { Button, DatePicker, Input, InputNumber, Checkbox, Space } from "antd";
import {
  MoreOutlined,
  SortAscendingOutlined,
  SortDescendingOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { useTranslation, useLanguage } from "../i18n/language";
import { isFiltered } from "../utils/table-view";
import type { FieldFilter, TableSort } from "../utils/table-view";

export function DateRangeControl({
  value,
  onChange,
  label,
}: {
  value?: FieldFilter;
  onChange: (value: FieldFilter) => void;
  label: string;
}) {
  const t = useTranslation();
  const id = useId();
  return (
    <>
      <label className="access-label" htmlFor={id + "-from"}>
        {label + " · " + t("Başlangıç tarihi")}
      </label>
      <label className="access-label" htmlFor={id + "-to"}>
        {label + " · " + t("Bitiş tarihi")}
      </label>
      <DatePicker.RangePicker
        id={{ start: id + "-from", end: id + "-to" }}
        allowEmpty={[true, true]}
        value={[
          value?.from ? dayjs(value.from) : null,
          value?.to ? dayjs(value.to) : null,
        ]}
        format="DD.MM.YYYY"
        placeholder={[t("Başlangıç tarihi"), t("Bitiş tarihi")]}
        onChange={(range) =>
          onChange({
            ...value,
            from: range?.[0]?.format("YYYY-MM-DD"),
            to: range?.[1]?.format("YYYY-MM-DD"),
          })
        }
      />
    </>
  );
}
interface Props {
  label: string;
  disabled?: boolean;
  sortable?: boolean;
  kind?: "text" | "select" | "date" | "number";
  options?: { value: string; label: string; icon?: string }[];
  filter?: FieldFilter;
  onFilter: (filter: FieldFilter) => void;
  sort?: TableSort["direction"];
  onReset: () => void;
  onSort: (direction: TableSort["direction"] | undefined) => void;
}
export function ColumnMenu({
  label,
  disabled,
  sortable = true,
  kind,
  options,
  filter,
  onFilter,
  sort,
  onSort,
  onReset,
}: Props) {
  const t = useTranslation(),
    [open, setOpen] = useState(false);
  const language = useLanguage();
  const [optionSearch, setOptionSearch] = useState("");
  const available = options ?? [];
  const selected = filter?.values ?? available.map((option) => option.value);
  const visible = available.filter((option) =>
    option.label
      .toLocaleLowerCase(language)
      .includes(optionSearch.trim().toLocaleLowerCase(language)),
  );
  function selectValues(values: string[]) {
    const allSelected =
      available.length > 0 &&
      available.every((option) => values.includes(option.value));
    onFilter({ values: allSelected ? undefined : values });
  }
  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setOptionSearch("");
  }
  const active = isFiltered(filter) || Boolean(sort);
  return (
    <div className="column-heading">
      <span>{label}</span>
      <MenuPopover
        trigger="click"
        open={open}
        onOpenChange={changeOpen}
        placement="bottom"
        destroyOnHidden
        title={label}
        content={
          <div className="column-menu">
            {kind ? (
              <>
                {sortable && (
                  <Space.Compact block>
                    <Button
                      disabled={disabled}
                      type={sort === "asc" ? "primary" : "default"}
                      icon={<SortAscendingOutlined aria-hidden />}
                      onClick={() => onSort("asc")}
                    >
                      {t("Artan")}
                    </Button>
                    <Button
                      disabled={disabled}
                      type={sort === "desc" ? "primary" : "default"}
                      icon={<SortDescendingOutlined aria-hidden />}
                      onClick={() => onSort("desc")}
                    >
                      {t("Azalan")}
                    </Button>
                  </Space.Compact>
                )}
                {disabled && (
                  <p className="column-source-note">
                    {t("Bu sütunun verileri henüz yüklenmedi.")}
                  </p>
                )}
                <label>{t("Bu sütunda filtrele")}</label>
                {kind === "text" && (
                  <Input
                    disabled={disabled}
                    aria-label={label + " · " + t("Ara")}
                    allowClear
                    value={filter?.text ?? ""}
                    onChange={(e) => onFilter({ text: e.target.value })}
                    placeholder={t("Ara")}
                  />
                )}
                {kind === "select" && (
                  <div className="checkbox-column-filter">
                    <Input
                      disabled={disabled}
                      aria-label={label + " · " + t("Seçeneklerde ara")}
                      placeholder={t("Ara")}
                      allowClear
                      value={optionSearch}
                      onChange={(event) => setOptionSearch(event.target.value)}
                    />
                    <div className="checkbox-filter-summary">
                      <Checkbox
                        disabled={disabled || !visible.length}
                        checked={
                          visible.length > 0 &&
                          visible.every((option) =>
                            selected.includes(option.value),
                          )
                        }
                        indeterminate={
                          visible.some((option) =>
                            selected.includes(option.value),
                          ) &&
                          !visible.every((option) =>
                            selected.includes(option.value),
                          )
                        }
                        onChange={(event) => {
                          const visibleKeys = new Set(
                            visible.map((option) => option.value),
                          );
                          selectValues(
                            event.target.checked
                              ? [...new Set([...selected, ...visibleKeys])]
                              : selected.filter(
                                  (value) => !visibleKeys.has(value),
                                ),
                          );
                        }}
                      >
                        {t(
                          optionSearch.trim()
                            ? "Görünenleri seç"
                            : "Tümünü seç",
                        )}
                      </Checkbox>
                      <span>
                        {
                          available.filter((option) =>
                            selected.includes(option.value),
                          ).length
                        }{" "}
                        / {available.length}
                      </span>
                    </div>
                    <div
                      className="checkbox-filter-list"
                      role="group"
                      aria-label={label + " · " + t("Seçenekler")}
                    >
                      {visible.map((option) => (
                        <Checkbox
                          key={option.value}
                          disabled={disabled}
                          checked={selected.includes(option.value)}
                          onChange={(event) =>
                            selectValues(
                              event.target.checked
                                ? [...selected, option.value]
                                : selected.filter(
                                    (value) => value !== option.value,
                                  ),
                            )
                          }
                        >
                          {option.icon ? (
                            <span className="priority-label">
                              <img
                                src={option.icon}
                                width={20}
                                height={20}
                                alt=""
                                aria-hidden="true"
                                draggable={false}
                              />
                              <span>{option.label}</span>
                            </span>
                          ) : (
                            option.label
                          )}
                        </Checkbox>
                      ))}
                      {!visible.length && <p>{t("Seçenek bulunamadı")}</p>}
                    </div>
                  </div>
                )}
                {kind === "date" && (
                  <DateRangeControl
                    label={label + " · " + t("Tarih aralığı")}
                    value={filter}
                    onChange={onFilter}
                  />
                )}
                {kind === "number" && (
                  <div className="number-range">
                    <InputNumber
                      disabled={disabled}
                      aria-label={t("En az")}
                      placeholder={t("En az")}
                      min={0}
                      value={filter?.min}
                      status={
                        filter?.min !== undefined &&
                        filter?.max !== undefined &&
                        filter.min > filter.max
                          ? "error"
                          : undefined
                      }
                      onChange={(min) =>
                        onFilter({ ...filter, min: min ?? undefined })
                      }
                    />
                    <InputNumber
                      disabled={disabled}
                      aria-label={t("En çok")}
                      placeholder={t("En çok")}
                      min={0}
                      value={filter?.max}
                      onChange={(max) =>
                        onFilter({ ...filter, max: max ?? undefined })
                      }
                    />
                  </div>
                )}
                <Button
                  type="text"
                  onClick={() => {
                    onReset();
                    setOptionSearch("");
                  }}
                >
                  {t("Sütunu sıfırla")}
                </Button>
              </>
            ) : (
              <p>
                {t("Düzenleme ve silme işlemleri ilgili satırdan yapılır.")}
              </p>
            )}
            <Button data-menu-exit onClick={() => changeOpen(false)}>
              {t("Kapat")}
            </Button>
          </div>
        }
      >
        <Button
          className="column-menu-trigger"
          size="small"
          type="text"
          aria-label={t("{column} sütun menüsü", { column: label })}
          aria-expanded={open}
          data-active={active}
          icon={<MoreOutlined aria-hidden />}
        />
      </MenuPopover>
    </div>
  );
}
