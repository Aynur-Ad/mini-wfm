import { getLanguage } from "../i18n/language";
import type { MessageKey } from "../i18n/messages";
export const maximumQuantity = 99999999999.99;
export function quantityError(
  value: unknown,
  unit = "",
  available?: number,
): MessageKey | undefined {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > maximumQuantity
  )
    return "Pozitif ve geçerli bir miktar girin.";
  if (unit === "PIECE" && !Number.isInteger(value))
    return "Adet için tam sayı girin.";
  if (Math.abs(value * 100 - Math.round(value * 100)) > 0.00001)
    return "Miktar en fazla iki ondalık basamak içerebilir.";
  if (available !== undefined && value > available)
    return "Miktar mevcut stoktan fazla olamaz.";
}
export function validPage(value: string | null) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 1000000 ? n : 1;
}
export function numberText(value: number | string | null | undefined) {
  return value === null ||
    value === undefined ||
    !Number.isFinite(Number(value))
    ? "—"
    : new Intl.NumberFormat(getLanguage() === "en" ? "en-US" : "tr-TR", {
        maximumFractionDigits: 2,
      }).format(Number(value));
}
