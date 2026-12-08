import type { ChainContext } from "../catalog/catalog-types";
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
  modern,
  saved,
  disabled,
  context,
}: {
  field: (typeof faultCodeFields)[number];
  context: ChainContext;
  modern: boolean;
  saved?: string | null;
  disabled: boolean;
}) {
  const t = useTranslation(),
    language = useLanguage(),
    form = Form.useFormInstance();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const query = useCodeOptions(
    field.key,
    undefined,
    search,
    modern && open,
    false,
    context,
    false,
    true,
  );
  const catalog = useFailureCatalog();
  useCodeLookup(modern && saved ? [saved] : []);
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
        disabled: true,
        label: node
          ? `${node.code} - ${language === "en" ? node.descriptionEn : node.description}${!node.active ? ` (${t("Arşivlenmiş")})` : ""}`
          : saved,
      });
  }
  return (
    <div>
      <Form.Item name={field.key} label={t(field.label)}>
        <Select<string>
          allowClear
          showSearch
          virtual
          listHeight={256}
          disabled={disabled || !modern}
          aria-busy={modern && query.isFetching}
          loading={modern && query.isFetching}
          placeholder={t("Kod seçin")}
          options={options}
          labelRender={({ value, label }) => {
            const stored = modern
              ? catalog.nodes.find(
                  (node) => node.field === field.key && node.code === value,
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
            form.setFields([
              { name: field.key, value: value ?? null, errors: [] },
            ]);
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
        {t(
          "Herhangi bir koddan başlayabilirsiniz. Diğer seçenekler seçimlerinize göre daralır.",
        )}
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
        {faultCodeFields.map((field) => (
          <CodeSelect
            key={field.key}
            field={field}
            context={Object.fromEntries(
              faultCodeFields
                .filter((f) => f.key !== field.key)
                .flatMap((f) =>
                  selection?.[f.key] ? [[f.key, selection[f.key]]] : [],
                ),
            )}
            saved={selection?.[field.key]}
            disabled={disabled}
            modern={modern}
          />
        ))}
      </div>
    </section>
  );
}
