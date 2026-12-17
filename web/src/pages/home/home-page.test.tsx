import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HomePage } from "./home-page";
import { getDashboardSummary } from "../../api/dashboard";
vi.mock("../../api/dashboard", () => ({ getDashboardSummary: vi.fn() }));
vi.mock("./dashboard-charts", () => ({
  DashboardCharts: () => <p>Özet grafikleri</p>,
}));
vi.mock("../../analytics/failure-analysis-section", () => ({
  DashboardFailureAnalysis: () => <p>Arıza ve çözüm analizi</p>,
}));
const summary = {
  openWorkOrders: 3,
  overdueWorkOrders: 2,
  urgentOpenWorkOrders: 1,
  unassignedOpenWorkOrders: 1,
  completedToday: 1,
  staffOnShiftToday: { count: 34, totalActive: 50 },
  pendingLeaves: 0,
  onLeaveToday: 0,
  last7Days: [],
  byTeam: [],
  generatedAt: "2026-12-15T11:32:00Z",
};
let client: QueryClient;
function setup() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.mocked(getDashboardSummary).mockReset();
});
afterEach(() => {
  cleanup();
  client?.clear();
});
it("sekiz kart, doğru filtreli bağlantılar ve Türkiye güncelleme saati", async () => {
  vi.mocked(getDashboardSummary).mockResolvedValue(summary);
  setup();
  expect(
    await screen.findByRole("link", { name: /Açık iş emri/ }),
  ).toHaveProperty(
    "href",
    expect.stringContaining("status=OPEN&status=ASSIGNED&status=IN_PROGRESS"),
  );
  expect(screen.getByRole("link", { name: /Geciken/ })).toHaveProperty(
    "href",
    expect.stringContaining("overdue=true"),
  );
  expect(screen.getByRole("link", { name: /Bugün tamamlanan/ })).toHaveProperty(
    "href",
    expect.stringContaining("completedOn=2026-12-15"),
  );
  expect(
    screen.getByRole("link", { name: /Bugün vardiyada/ }).textContent,
  ).toContain("34 / 50");
  expect(screen.getByRole("link", { name: /Bekleyen izin/ })).toHaveProperty(
    "href",
    expect.stringContaining("/leaves?status=PENDING"),
  );
  expect(screen.getByText(/Son güncelleme: 14:32/)).toBeTruthy();
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { name: "Genel bakış" })).toBeTruthy();
  expect(screen.queryByText("Diğer operasyon göstergeleri")).toBeNull();
  expect(screen.queryByText("İş emirlerinin durumu")).toBeNull();
  expect(screen.queryByText("Haftalık vardiya dağılımı")).toBeNull();
  expect(screen.queryByText("Organizasyon")).toBeNull();
  expect(
    screen.queryByRole("link", { name: /Bu haftaki vardiyalar/ }),
  ).toBeNull();
  expect(screen.queryByText("Arıza ve çözüm analizi")).toBeNull();
  fireEvent.click(screen.getByText("Arıza ve Kök Neden Analizi"));
  expect(await screen.findByText("Arıza ve çözüm analizi")).toBeTruthy();
  expect(document.querySelectorAll(".home-summary-card")).toHaveLength(8);
  expect(await screen.findByText("Özet grafikleri")).toBeTruthy();
});
it("yüklenirken skeleton, hata durumunda açıklama", async () => {
  vi.mocked(getDashboardSummary).mockRejectedValue(new Error("offline"));
  setup();
  expect(
    screen.getByRole("status", { name: "Ana sayfa özeti yükleniyor" }),
  ).toBeTruthy();
  expect(await screen.findByText("Ana sayfa özeti yüklenemedi")).toBeTruthy();
  expect(screen.queryByText("Haftalık vardiya dağılımı")).toBeNull();
  expect(screen.queryByText("Arıza ve çözüm analizi")).toBeNull();
  fireEvent.click(screen.getByText("Arıza ve Kök Neden Analizi"));
  expect(await screen.findByText("Arıza ve çözüm analizi")).toBeTruthy();
});
it("acil ve atanmamış kartları kapalı işleri dışlar", async () => {
  vi.mocked(getDashboardSummary).mockResolvedValue(summary);
  setup();
  for (const [label, key, value] of [
    ["Acil açık işler", "priority", "URGENT"],
    ["Atanmamış işler", "teamId", "none"],
  ]) {
    const link = await screen.findByRole("link", { name: new RegExp(label) });
    const params = new URL((link as HTMLAnchorElement).href).searchParams;
    expect(params.getAll("status")).toEqual([
      "OPEN",
      "ASSIGNED",
      "IN_PROGRESS",
    ]);
    expect(params.get(key)).toBe(value);
  }
});
it("ilk hatadan sonra yenile ile özet tekrar alınır", async () => {
  vi.mocked(getDashboardSummary)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(summary);
  setup();
  fireEvent.click(await screen.findByRole("button", { name: "Yenile" }));
  expect(await screen.findByRole("link", { name: /Geciken/ })).toBeTruthy();
  expect(getDashboardSummary).toHaveBeenCalledTimes(2);
});
