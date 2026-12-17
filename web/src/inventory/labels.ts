import { useLanguage } from "../i18n/language";
const labels: Record<
  "tr" | "en",
  {
    nameLabel: string;
    unitLabels: Record<string, string>;
    typeLabels: Record<string, string>;
  }
> = {
  tr: {
    nameLabel: "Ad",
    unitLabels: { PIECE: "adet", METER: "metre", KG: "kg" },
    typeLabels: { CENTRAL: "Merkez", REGIONAL: "Bölge", VEHICLE: "Araç" },
  },
  en: {
    nameLabel: "Name",
    unitLabels: { PIECE: "pcs", METER: "m", KG: "kg" },
    typeLabels: {
      CENTRAL: "Central",
      REGIONAL: "Regional",
      VEHICLE: "Vehicle",
    },
  },
};
export function useInventoryLabels() {
  return labels[useLanguage()];
}
