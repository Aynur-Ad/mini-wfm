import { FileProtectOutlined } from "@ant-design/icons";
import { useTranslation } from "../i18n/language";
import { faultCodeCatalog, faultCodeFields } from "./fault-codes";
import type { FaultCodeSelection } from "./fault-codes";
import "./fault-codes.css";
export function FaultCodesCard({ order }: { order: FaultCodeSelection }) {
  const t = useTranslation();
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
          return (
            <div className="fault-code-cell" key={field.key}>
              <dt>{t(field.label)}</dt>
              <dd>
                {code ? (
                  <>
                    <span className="fault-code-badge">{code}</span>
                    <span>
                      {item ? t(item.description) : t("Tanımsız kod")}
                    </span>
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
