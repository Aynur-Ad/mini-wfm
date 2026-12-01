import { describe, it, expect } from "vitest";
import {
  summarizeTeams,
  validReportRange,
  serializeCsv,
  notificationOrderCode,
} from "./reporting";
import type { TeamSummary } from "../api/operations";
const row: TeamSummary = {
  teamId: 1,
  teamName: "Bakım",
  activeMemberCount: 3,
  totalShiftHours: 4.5,
  overdueWorkOrderCount: 2,
  workOrderCounts: {
    OPEN: 0,
    ASSIGNED: 2,
    IN_PROGRESS: 1,
    COMPLETED: 5,
    CANCELLED: 1,
  },
};
describe("Rapor hesapları ve dışa aktarım", () => {
  it("tarih aralığını servisle aynı 31 günlük sınıra göre doğrular", () => {
    expect(
      validReportRange("2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z"),
    ).toBe(true);
    expect(validReportRange("2026-12-01", "2027-01-02")).toBe(false);
    expect(validReportRange("2026-12-01", "2026-12-01")).toBe(false);
    expect(validReportRange("invalid", "invalid")).toBe(false);
  });
  it("ekip saatlerini, üyeleri ve iş emri durumlarını tekrar çoğaltmadan toplar", () => {
    const result = summarizeTeams([
      row,
      { ...row, teamId: 2, totalShiftHours: 1.25 },
    ]);
    expect(result.hours).toBe(5.75);
    expect(result.members).toBe(6);
    expect(result.total).toBe(18);
    expect(result.overdue).toBe(4);
    expect(result.counts.COMPLETED).toBe(10);
    expect(summarizeTeams([]).total).toBe(0);
  });
  it("CSV metinlerini kaçırır; elektronik tablo formüllerinin çalışmasını engeller", () => {
    const csv = serializeCsv([
      ['=HYPERLINK("bad")', " +SUM(1)", "Normal;metin", "Satır\nİki"],
    ]);
    expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
    expect(csv).toContain('"\' +SUM(1)"');
    expect(csv).toContain('"Normal;metin"');
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });
  it("bildirimin iş emri kodunu bulur; hesap/personel kimliği varsayımı yapmaz", () => {
    expect(
      notificationOrderCode("IE-2026-00015 numaralı iş emri gecikti."),
    ).toBe("IE-2026-00015");
    expect(notificationOrderCode("Bildirim yok")).toBeUndefined();
  });
});
