import { useTranslation } from "../i18n/language";
import { useInventoryLabels } from "./labels";
import { numberText, quantityError } from "./policy";
export function StockPreview({
  operation,
  current,
  target,
  quantity,
  unit,
}: {
  operation?: "in" | "out" | "transfer";
  current?: number;
  target?: number;
  quantity?: number;
  unit?: string;
}) {
  const t = useTranslation();
  const { unitLabels } = useInventoryLabels();
  if (!operation || current === undefined || !unit) return null;
  const unitLabel = unitLabels[unit];
  const delta =
    quantity !== undefined &&
    !quantityError(quantity, unit, operation === "in" ? undefined : current)
      ? Math.round(quantity * 100)
      : undefined;
  function line(label: string, value: number, increase: boolean) {
    const after =
      delta !== undefined
        ? (Math.round(value * 100) + (increase ? 1 : -1) * delta) / 100
        : undefined;
    return (
      <div>
        <span>
          {label}{" "}
          <strong>
            {numberText(value)} {unitLabel}
          </strong>
        </span>
        {after !== undefined && (
          <span>
            {t("İşlem sonrası stok")}{" "}
            <strong>
              {numberText(after)} {unitLabel}
            </strong>
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="inventory-preview" role="status" aria-live="polite">
      {line(
        operation === "transfer" ? t("Kaynak depo") : t("Mevcut stok"),
        current,
        operation === "in",
      )}
      {operation === "transfer" &&
        target !== undefined &&
        line(t("Hedef depo"), target, true)}
    </div>
  );
}
