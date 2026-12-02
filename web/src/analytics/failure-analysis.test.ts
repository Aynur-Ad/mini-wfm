import { describe, it, expect } from "vitest";
import {
  analysisTotals,
  distribution,
  largestSlices,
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
