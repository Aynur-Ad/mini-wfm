import { FileProtectOutlined } from "@ant-design/icons";
import { useLanguage, useTranslation } from "../i18n/language";
import { useCodeLookup } from "../catalog/use-code-options";
import { useFailureCatalog } from "../catalog/use-failure-catalog";
import { faultCodeCatalog, faultCodeFields } from "./fault-codes";
import type { FaultCodeSelection } from "./fault-codes";
import "./fault-codes.css";
export function FaultCodesCard({ order }: { order: FaultCodeSelection }) {
  const t = useTranslation();
  const language = useLanguage();
  const catalog = useFailureCatalog();
  useCodeLookup(
    order.faultCodeVersion === "edas-v2"
      ? faultCodeFields.flatMap(({ key }) => (order[key] ? [order[key]!] : []))
      : [],
  );
  return (
    <section className="fault-codes-card" aria-labelledby="fault-codes-title">
      <h2 id="fault-codes-title">
        <FileProtectOutlined aria-hidden />
        {t("Arıza ve Çözüm Kodları")}
      </h2>
      <dl className="fault-codes-grid">
        {faultCodeFields.map((field) => {
          const code = order[field.key],
            item = faultCodeCatalog[field.key].find(
              (item) => item.code === code,
            );
          const modern =
            order.faultCodeVersion === "edas-v2"
              ? catalog.nodes.find(
                  (item) => item.field === field.key && item.code === code,
                )
              : undefined;
          const description =
            order.faultCodeVersion === "edas-v2"
              ? modern
                ? language === "en"
                  ? modern.descriptionEn
                  : modern.description
                : t("Tanımsız kod")
              : item
                ? t(item.description)
                : t("Tanımsız kod");
          return (
            <div className="fault-code-cell" key={field.key}>
              <dt>{t(field.label)}</dt>
              <dd>
                {code ? (
                  <>
                    <span className="fault-code-badge">{code}</span>
                    <span>{description}</span>
                  </>
                ) : (
                  <span className="fault-code-empty">{t("Belirtilmedi")}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
