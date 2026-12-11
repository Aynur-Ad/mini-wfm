import { useFailureCatalog } from "../catalog/use-failure-catalog";
import { Alert, Button, Form, Input, Select, Spin } from "antd";
import { DownOutlined, SearchOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { useLanguage, useTranslation } from "../i18n/language";
import {
  getReasonCodes,
  getCauseCodes,
  getRootCauseCodes,
  getResolutionCodes,
} from "../services/failureCodeService";
import {
  faultCodeCatalog,
  faultCodeFields,
  matchesFaultCode,
  cascadePatch,
} from "./fault-codes";
import type { FaultCodeSelection } from "./fault-codes";
import "./fault-codes.css";

export function FaultCodeFields({ disabled = false }: { disabled?: boolean }) {
  const catalog = useFailureCatalog();
  const selection = Form.useWatch([], Form.useFormInstance()) as
    Record<string, string | null> | undefined;
  const t = useTranslation(),
    language = useLanguage(),
    form = Form.useFormInstance();
  const version = Form.useWatch(
    "faultCodeVersion",
    form,
  ) as FaultCodeSelection["faultCodeVersion"];
  const reason = Form.useWatch("reasonCode", form) as string | null;
  const cause = Form.useWatch("causeCode", form) as string | null;
  const root = Form.useWatch("rootCauseCode", form) as string | null;
  const modern = version === "edas-v2";
  const queries = [
    useQuery({
      queryKey: ["failure-codes", "reasons"],
      queryFn: ({ signal }) => getReasonCodes(signal),
      enabled: modern,
      staleTime: 300000,
    }),
    useQuery({
      queryKey: ["failure-codes", "causes", reason],
      queryFn: ({ signal }) => getCauseCodes(reason!, signal),
      enabled: modern && !!reason,
      staleTime: 300000,
    }),
    useQuery({
      queryKey: ["failure-codes", "roots", cause],
      queryFn: ({ signal }) => getRootCauseCodes(cause!, signal),
      enabled: modern && !!cause,
      staleTime: 300000,
    }),
    useQuery({
      queryKey: ["failure-codes", "resolutions", root],
      queryFn: ({ signal }) => getResolutionCodes(root!, signal),
      enabled: modern && !!root,
      staleTime: 300000,
    }),
  ];
  const parents = [true, !!reason, !!cause, !!root];
  const placeholders = [
    "Kod seçin",
    "Önce neden kodu seçiniz",
    "Önce sebep kodu seçiniz",
    "Önce kök neden kodu seçiniz",
  ] as const;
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
                  reasonCode: null,
                  causeCode: null,
                  rootCauseCode: null,
                  resolutionCode: null,
                })
              }
            >
              {t("Yeni kataloğa geç")}
            </Button>
          }
        />
      )}
      <div className="order-form-grid">
        {faultCodeFields.map((field, index) => {
          const query = queries[index];
          const options: {
            value: string;
            label: string;
            disabled?: boolean;
          }[] = modern
            ? (query.data ?? []).map((item) => ({
                value: item.id,
                label: `${item.code} - ${language === "en" ? item.descriptionEn : item.description}`,
              }))
            : faultCodeCatalog[field.key].map((item) => ({
                value: item.code,
                label: `${item.code} - ${t(item.description)}`,
              }));
          const saved = selection?.[field.key];
          if (
            modern &&
            saved &&
            !options.some((option) => option.value === saved)
          ) {
            const archived = catalog.nodes.find(
              (node) => node.id === saved && node.field === field.key,
            );
            if (archived)
              options.push({
                disabled: true,
                value: saved,
                label: `${archived.code} - ${language === "en" ? archived.descriptionEn : archived.description} (${t("Arşivlenmiş")})`,
              });
          }
          return (
            <div key={field.key}>
              <Form.Item name={field.key} label={t(field.label)}>
                <Select<string>
                  allowClear
                  showSearch
                  disabled={
                    disabled || !modern || !parents[index] || query.isError
                  }
                  aria-busy={modern && query.isFetching}
                  loading={modern && query.isFetching}
                  placeholder={t(
                    parents[index] ? "Kod seçin" : placeholders[index],
                  )}
                  options={options}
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
                  filterOption={(search, option) =>
                    matchesFaultCode(search, String(option?.label ?? ""))
                  }
                  onChange={(value) =>
                    form.setFields(
                      Object.entries(
                        cascadePatch(field.key, value ?? null),
                      ).map(([name, value]) => ({ name, value, errors: [] })),
                    )
                  }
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
        })}
      </div>
    </section>
  );
}
