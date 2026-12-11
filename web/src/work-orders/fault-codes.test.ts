import { describe, it, expect } from "vitest";
import {
  faultCodeCatalog,
  suggestedCodes,
  matchesFaultCode,
  needsCompletionCodes,
} from "./fault-codes";
describe("Elektrik dağıtım kod kataloğu", () => {
  it("16 benzersiz kodu ve istenen CZM-05 değerini içerir", () => {
    const codes = Object.values(faultCodeCatalog)
      .flat()
      .map((item) => item.code);
    expect(new Set(codes).size).toBe(16);
    expect(codes).toContain("CZM-05");
    expect(codes).not.toContain("CZM-04");
  });
  it("neden değiştiğinde uygun önerileri verir, asıl seçenekleri kısıtlamaz", () => {
    expect(suggestedCodes("rootCauseCode", "ARZ-01")).toContain("KNK-02");
    expect(suggestedCodes("rootCauseCode", "ARZ-03")).toContain("KNK-03");
    expect(suggestedCodes("resolutionCode", "ARZ-01")).toEqual([]);
    expect(faultCodeCatalog.rootCauseCode).toHaveLength(4);
  });
  it("kod, açıklama ve Türkçe karakterlerle arar", () => {
    expect(
      matchesFaultCode("knk-02", "KNK-02 - Kablo İzolasyon Eskimesi"),
    ).toBe(true);
    expect(
      matchesFaultCode("izolasyon", "KNK-02 - Kablo İzolasyon Eskimesi"),
    ).toBe(true);
    expect(
      matchesFaultCode(
        "YILDIRIM",
        "SBP-01 - Olumsuz Hava Koşulları / Yıldırım",
      ),
    ).toBe(true);
  });
  it("iki kapanış alanını da zorunlu tutar", () => {
    expect(needsCompletionCodes({ rootCauseCode: "KNK-02" })).toBe(true);
    expect(needsCompletionCodes({ resolutionCode: "CZM-05" })).toBe(true);
    expect(
      needsCompletionCodes({
        rootCauseCode: "KNK-02",
        resolutionCode: "CZM-05",
      }),
    ).toBe(false);
  });
});
