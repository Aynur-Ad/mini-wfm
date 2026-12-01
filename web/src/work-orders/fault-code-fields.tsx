import { Form, Select } from "antd";
import { DownOutlined, SearchOutlined } from "@ant-design/icons";
import { useTranslation } from "../i18n/language";
import {
  faultCodeCatalog,
  faultCodeFields,
  suggestedCodes,
  matchesFaultCode,
} from "./fault-codes";
import "./fault-codes.css";
export function FaultCodeFields() {
  const t = useTranslation();
  const reason = Form.useWatch<string | undefined>("reasonCode");
  return (
    <section
      className="fault-code-form"
      aria-labelledby="fault-code-form-title"
    >
      <h3 id="fault-code-form-title">{t("Arıza ve Çözüm Kodları")}</h3>
      <p className="fault-code-hint">
        {t("Koda veya açıklamaya göre arayabilirsiniz")}
      </p>
      <div className="order-form-grid">
        {faultCodeFields.map((field) => {
          const recommended = suggestedCodes(field.key, reason);
          const options = faultCodeCatalog[field.key].map((item) => ({
            value: item.code,
            label: `${item.code} - ${t(item.description)}`,
          }));
          const grouped = recommended.length
            ? [
                {
                  label: t("Önerilen kodlar"),
                  options: recommended.flatMap((code) =>
                    options.filter((item) => item.value === code),
                  ),
                },
                {
                  label: t("Diğer kodlar"),
                  options: options.filter(
                    (item) => !recommended.includes(item.value),
                  ),
                },
              ]
            : options;
          return (
            <Form.Item key={field.key} name={field.key} label={t(field.label)}>
              <Select<string>
                allowClear
                showSearch
                placeholder={t("Kod seçin")}
                options={grouped}
                className="fault-code-select"
                classNames={{ popup: { root: "fault-code-options" } }}
                suffixIcon={
                  <span className="fault-code-select-icons">
                    <SearchOutlined aria-hidden />
                    <DownOutlined aria-hidden />
                  </span>
                }
                filterOption={(search, option) =>
                  typeof option?.value === "string" &&
                  matchesFaultCode(search, String(option?.label ?? ""))
                }
              />
            </Form.Item>
          );
        })}
      </div>
    </section>
  );
}
