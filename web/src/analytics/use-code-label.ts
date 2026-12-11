import { useCodeLookup } from "../catalog/use-code-options";
import {
  normalizeAnalysisCode,
  type FailureAnalysisRow,
} from "./failure-analysis";
import { faultCodeFields } from "../work-orders/fault-codes";
import { useLanguage, useTranslation } from "../i18n/language";
import { useFailureCatalog } from "../catalog/use-failure-catalog";
import { faultCodeCatalog } from "../work-orders/fault-codes";
import type { FaultCodeField } from "../work-orders/fault-codes";
import type { FailureCode } from "../services/failureCodeService";
export function useCodeLabel(rows: FailureAnalysisRow[] = []) {
  useCodeLookup(
    rows
      .filter((row) => row.faultCodeVersion === "edas-v2")
      .flatMap((row) =>
        faultCodeFields.flatMap(({ key }) => (row[key] ? [row[key]!] : [])),
      ),
  );
  const { nodes } = useFailureCatalog();
  const language = useLanguage(),
    t = useTranslation();
  return (field: FaultCodeField, value: string | null, version: string) => {
    const code = normalizeAnalysisCode(value);
    if (version === "other") return t("Diğer");
    if (!code) return t("Belirtilmedi");
    const legacy = version !== "edas-v2";
    const item = legacy
      ? faultCodeCatalog[field].find((x) => x.code === code)
      : nodes.find((x) => x.field === field && x.code === code);
    const description = item
      ? legacy
        ? t(
            (item as (typeof faultCodeCatalog)[FaultCodeField][number])
              .description,
          )
        : language === "en"
          ? (item as FailureCode).descriptionEn
          : item.description
      : t("Tanımsız kod");
    return `${code} · ${description}${legacy ? " (" + t("Eski katalog") + ")" : ""}`;
  };
}
