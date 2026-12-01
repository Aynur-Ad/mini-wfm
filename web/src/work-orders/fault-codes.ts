import type { MessageKey } from "../i18n/messages";
export const faultCodeFields = [
  { key: "reasonCode", label: "Neden Kodu" },
  { key: "causeCode", label: "Sebep Kodu" },
  { key: "rootCauseCode", label: "Kök Neden Kodu" },
  { key: "resolutionCode", label: "Çözüm Kodu" },
] as const satisfies readonly { key: string; label: MessageKey }[];
export type FaultCodeField = (typeof faultCodeFields)[number]["key"];
export type FaultCodeSelection = Partial<Record<FaultCodeField, string | null>>;
export interface FaultCodeOption {
  code: string;
  description: MessageKey;
}
// Project sample catalog; suggestions guide selection without restricting the other codes.
export const faultCodeCatalog: Record<
  FaultCodeField,
  readonly FaultCodeOption[]
> = {
  reasonCode: [
    { code: "ARZ-01", description: "OG/AG Şebeke Kesintisi" },
    { code: "ARZ-02", description: "Dağıtım Trafosu / Pano Arızası" },
    { code: "ARZ-03", description: "Sayaç / Ölçüm Devresi Arızası" },
    { code: "ARZ-04", description: "Sokak Aydınlatma Arızası" },
  ],
  causeCode: [
    { code: "SBP-01", description: "Olumsuz Hava Koşulları / Yıldırım" },
    { code: "SBP-02", description: "3. Şahıs Kazı / Fiziki Hasar" },
    { code: "SBP-03", description: "Ağaç Teması / Yabancı Cisim" },
    { code: "SBP-04", description: "Aşırı Yüklenme / Kısa Devre" },
  ],
  rootCauseCode: [
    { code: "KNK-01", description: "Ekonomik Ömür Tamamlanması" },
    { code: "KNK-02", description: "Kablo İzolasyon Eskimesi" },
    { code: "KNK-03", description: "Gevşek Klemens / Hatalı Montaj" },
    { code: "KNK-04", description: "Yetersiz Kesit / Kapasite Aşımı" },
  ],
  resolutionCode: [
    { code: "CZM-01", description: "Sigorta / Kesici Değişimi" },
    { code: "CZM-02", description: "Trafo / Pano Bakım ve Onarımı" },
    { code: "CZM-03", description: "Bağlantı Sıkılaştırma / Klemens Yenileme" },
    { code: "CZM-05", description: "Kablo Eki ve İzolasyon Yenileme" },
  ],
};
const recommendations: Record<
  string,
  { causeCode: readonly string[]; rootCauseCode: readonly string[] }
> = {
  "ARZ-01": {
    causeCode: ["SBP-01", "SBP-02", "SBP-03"],
    rootCauseCode: ["KNK-02", "KNK-04"],
  },
  "ARZ-02": {
    causeCode: ["SBP-04", "SBP-01"],
    rootCauseCode: ["KNK-01", "KNK-03", "KNK-04"],
  },
  "ARZ-03": {
    causeCode: ["SBP-04", "SBP-02"],
    rootCauseCode: ["KNK-03", "KNK-01"],
  },
  "ARZ-04": {
    causeCode: ["SBP-01", "SBP-03"],
    rootCauseCode: ["KNK-02", "KNK-03"],
  },
};
export function suggestedCodes(
  field: FaultCodeField,
  reason?: string | null,
): readonly string[] {
  return reason && (field === "causeCode" || field === "rootCauseCode")
    ? (recommendations[reason]?.[field] ?? [])
    : [];
}
export function needsCompletionCodes(order: FaultCodeSelection) {
  return !order.rootCauseCode || !order.resolutionCode;
}
export function matchesFaultCode(search: string, label: string) {
  const normalize = (value: string) =>
    value
      .toLocaleLowerCase("tr")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ı/g, "i");
  return normalize(label).includes(normalize(search));
}
