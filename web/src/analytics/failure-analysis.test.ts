import { describe, it, expect } from "vitest";
import {
  analysisTotals,
  distribution,
  largestSlices,
  identity,
  normalizeAnalysisCode,
} from "./failure-analysis";
import type { FailureAnalysisRow } from "./failure-analysis";
const row: FailureAnalysisRow = {
  faultCodeVersion: "edas-v2",
  reasonCode: "ARZ-01",
  causeCode: "SBP-01",
  rootCauseCode: "KNK-02",
  resolutionCode: "CZM-02",
  count: 4,
  completedCount: 3,
  timedCount: 2,
  averageMinutes: 30,
};
describe("Arıza analiz hesapları", () => {
  it("ortalamaları iş emri örnek sayısına göre ağırlıklandırır", () => {
    const rows = [
      row,
      {
        ...row,
        count: 2,
        completedCount: 1,
        timedCount: 1,
        averageMinutes: 90,
      },
    ];
    expect(distribution(rows, "reasonCode")[0]).toMatchObject({
      count: 6,
      timedCount: 3,
      averageMinutes: 50,
    });
    expect(analysisTotals(rows)).toMatchObject({
      count: 6,
      completed: 4,
      timedCount: 3,
      averageMinutes: 50,
    });
  });
  it("eski ve yeni katalogdaki aynı ID anlamlarını birleştirmez; eksik kodları sayar", () => {
    const items = distribution(
      [
        row,
        { ...row, faultCodeVersion: "legacy-v1" },
        { ...row, reasonCode: null },
      ],
      "reasonCode",
    );
    expect(items).toHaveLength(3);
    expect(items.reduce((s, x) => s + x.count, 0)).toBe(12);
  });
  it("eksik geçmişi ortalamaya katmaz, sıfır süreyi korur", () => {
    expect(
      analysisTotals([{ ...row, timedCount: 0, averageMinutes: null }])
        .averageMinutes,
    ).toBeNull();
    expect(analysisTotals([{ ...row, averageMinutes: 0 }]).averageMinutes).toBe(
      0,
    );
  });
  it("halka grafikte kalanları diğer grubuna alır ve toplamı korur", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      ...distribution([row], "reasonCode")[0],
      key: String(i),
      count: i + 1,
    }));
    expect(largestSlices(items)).toHaveLength(6);
    expect(largestSlices(items).reduce((s, x) => s + x.count, 0)).toBe(55);
  });
});

describe("Eksik analiz kategorilerinin normalleştirilmesi", () => {
  it.each([
    "reasonCode",
    "causeCode",
    "rootCauseCode",
    "resolutionCode",
  ] as const)(
    "%s: farklı katalogların boş kodlarını tek grupta birleştirir",
    (field) => {
      const items = distribution(
        [
          {
            ...row,
            [field]: null,
            count: 1602,
            timedCount: 2,
            averageMinutes: 30,
          },
          {
            ...row,
            [field]: " \t\n",
            faultCodeVersion: "legacy-v1",
            count: 16,
            timedCount: 1,
            averageMinutes: 90,
          },
        ],
        field,
      );
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        code: null,
        count: 1618,
        timedCount: 3,
        averageMinutes: 50,
      });
      expect(((items[0].count / 2022) * 100).toFixed(1)).toBe("80.0");
      expect(items[0].key).toBe(identity("legacy-v1", ""));
    },
  );
  it("null, undefined ve Unicode boşluk aynı anahtardır; gerçek bilinmeyen kod korunur", () => {
    for (const value of [null, undefined, "", " ", "\t\r\n", "\u00a0"]) {
      expect(normalizeAnalysisCode(value)).toBeNull();
      expect(identity("legacy-v1", value)).toBe(identity("edas-v2", null));
    }
    expect(identity("edas-v2", " KNK-02 ")).toBe(identity("edas-v2", "KNK-02"));
    expect(identity("legacy-v1", "KNK-02")).not.toBe(
      identity("edas-v2", "KNK-02"),
    );
    expect(normalizeAnalysisCode("KNK-ZZ")).toBe("KNK-ZZ");
  });
  it("Diğer grubuna alınan eksik kategori seçilebilir kalır ve toplam korunur", () => {
    const groups = distribution(
      [
        { ...row, rootCauseCode: null, count: 2 },
        { ...row, rootCauseCode: "", faultCodeVersion: "legacy-v1", count: 3 },
        ...Array.from({ length: 7 }, (_, i) => ({
          ...row,
          rootCauseCode: `KNK-${i}`,
          count: 10,
        })),
      ],
      "rootCauseCode",
    );
    const slices = largestSlices(groups);
    expect(slices.reduce((sum, group) => sum + group.count, 0)).toBe(75);
    expect(slices.find((group) => group.key === "other")?.memberKeys).toContain(
      identity("edas-v2", null),
    );
  });
});
