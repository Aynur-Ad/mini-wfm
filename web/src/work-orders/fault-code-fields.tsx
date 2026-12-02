import { useState } from "react";
import { Alert, Button, Form, Input, Select, Spin } from "antd";
import { DownOutlined, SearchOutlined } from "@ant-design/icons";
import { useLanguage, useTranslation } from "../i18n/language";
import { useCodeOptions, useCodeLookup } from "../catalog/use-code-options";
import { useFailureCatalog } from "../catalog/use-failure-catalog";
import {
  faultCodeCatalog,
  faultCodeFields,
  cascadePatch,
  matchesFaultCode,
} from "./fault-codes";
import type { FaultCodeField, FaultCodeSelection } from "./fault-codes";
import "./fault-codes.css";
function CodeSelect({
  field,
  index,
  modern,
  parent,
  saved,
  disabled,
  autoLoad,
  onCascade,
}: {
  field: (typeof faultCodeFields)[number];
  index: number;
  modern: boolean;
  parent?: string | null;
  saved?: string | null;
  disabled: boolean;
  autoLoad: boolean;
  onCascade: (value: string | null) => void;
}) {
  const t = useTranslation(),
    language = useLanguage(),
    form = Form.useFormInstance();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const query = useCodeOptions(
    field.key,
    parent,
    search,
    modern && (index === 0 || autoLoad || open),
  );
  const catalog = useFailureCatalog();
  useCodeLookup(modern && saved ? [saved] : []);
  const canSelect = index === 0 || !!parent;
  const options: { value: string; label: string; disabled?: boolean }[] = modern
    ? query.rows.map((node) => ({
        value: node.code,
        label: `${node.code} - ${language === "en" ? node.descriptionEn : node.description}`,
      }))
    : faultCodeCatalog[field.key].map((node) => ({
        value: node.code,
        label: `${node.code} - ${t(node.description)}`,
      }));
  if (modern && saved && !options.some((option) => option.value === saved)) {
    const node = catalog.nodes.find(
      (item) => item.field === field.key && item.code === saved,
    );
    if (node?.active)
      options.unshift({
        value: saved,
        disabled: node ? !node.active : true,
        label: node
          ? `${node.code} - ${language === "en" ? node.descriptionEn : node.description}${!node.active ? ` (${t("Arşivlenmiş")})` : ""}`
          : saved,
      });
  }
  const placeholders = [
    "Kod seçin",
    "Önce neden kodu seçiniz",
    "Önce sebep kodu seçiniz",
    "Önce kök neden kodu seçiniz",
  ] as const;
  return (
    <div>
      <Form.Item name={field.key} label={t(field.label)}>
        <Select<string>
          allowClear
          showSearch
          virtual
          listHeight={256}
          disabled={disabled || !modern || !canSelect}
          aria-busy={modern && query.isFetching}
          loading={modern && query.isFetching}
          placeholder={t(canSelect ? "Kod seçin" : placeholders[index])}
          options={options}
          labelRender={({ value, label }) => {
            const stored = modern
              ? catalog.nodes.find(
                  (node) => node.field === field.key && node.id === value,
                )
              : undefined;
            return stored
              ? `${stored.code} - ${language === "en" ? stored.descriptionEn : stored.description}${stored.active ? "" : ` (${t("Pasif")})`}`
              : (label ?? value);
          }}
          className="fault-code-select"
          classNames={{ popup: { root: "fault-code-options" } }}
          notFoundContent={
            query.isFetching ? (
              <Spin size="small" />
            ) : (
              t("Eşleşen kod bulunamadı")
            )
          }
          suffixIcon={
            <span className="fault-code-select-icons">
              <SearchOutlined aria-hidden />
              <DownOutlined aria-hidden />
            </span>
          }
          filterOption={
            modern
              ? false
              : (term, option) =>
                  matchesFaultCode(term, String(option?.label ?? ""))
          }
          onSearch={setSearch}
          onOpenChange={(open) => {
            setOpen(open);
            if (!open) setSearch("");
          }}
          onPopupScroll={(event) => {
            const el = event.currentTarget;
            if (
              el.scrollHeight - el.scrollTop - el.clientHeight < 64 &&
              query.hasNextPage &&
              !query.isFetching
            )
              void query.fetchNextPage();
          }}
          onChange={(value) => {
            setSearch("");
            onCascade(value ?? null);
            form.setFields(
              Object.entries(cascadePatch(field.key, value ?? null)).map(
                ([name, value]) => ({ name, value, errors: [] }),
              ),
            );
          }}
        />
      </Form.Item>
      {modern && query.isError && (
        <div role="alert" className="fault-code-load-error">
          {t("Kodlar yüklenemedi.")}{" "}
          <Button type="link" onClick={() => void query.refetch()}>
            {t("Tekrar dene")}
          </Button>
        </div>
      )}
    </div>
  );
}
export function FaultCodeFields({ disabled = false }: { disabled?: boolean }) {
  const form = Form.useFormInstance(),
    t = useTranslation();
  const selection = Form.useWatch([], form) as
    Record<FaultCodeField, string | null> | undefined;
  const version = Form.useWatch(
    "faultCodeVersion",
    form,
  ) as FaultCodeSelection["faultCodeVersion"];
  const modern = version === "edas-v2";
  const [activated, setActivated] = useState([true, false, false, false]);
  const parents = [
    undefined,
    selection?.reasonCode,
    selection?.causeCode,
    selection?.rootCauseCode,
  ];
  return (
    <section
      className="fault-code-form"
      aria-labelledby="fault-code-form-title"
    >
      <Form.Item name="faultCodeVersion" hidden>
        <Input />
      </Form.Item>
      <h3 id="fault-code-form-title">{t("Arıza ve Çözüm Kodları")}</h3>
      <p className="fault-code-hint">
        {t("Koda veya açıklamaya göre arayabilirsiniz")}
      </p>
      {!modern && (
        <Alert
          type="info"
          showIcon
          title={t("Bu kayıt eski kod kataloğunu kullanıyor.")}
          description={t(
            "Mevcut kodların anlamı korunur. Yeni kataloğa geçiş tüm kod seçimlerini temizler.",
          )}
          action={
            <Button
              disabled={disabled}
              onClick={() =>
                form.setFieldsValue({
                  faultCodeVersion: "edas-v2",
                  ...cascadePatch("reasonCode", null),
                })
              }
            >
              {t("Yeni kataloğa geç")}
            </Button>
          }
        />
      )}
      <div className="order-form-grid">
        {faultCodeFields.map((field, index) => (
          <CodeSelect
            key={`${field.key}-${parents[index] ?? "none"}`}
            field={field}
            index={index}
            parent={parents[index]}
            saved={selection?.[field.key]}
            disabled={disabled}
            modern={modern}
            autoLoad={activated[index]}
            onCascade={(value) =>
              setActivated((old) =>
                old.map((active, i) =>
                  i === index + 1 ? !!value : i > index + 1 ? false : active,
                ),
              )
            }
          />
        ))}
      </div>
    </section>
  );
}
