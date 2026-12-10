import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HomePage } from "./home-page";
import { getDashboardSummary } from "../../api/dashboard";
vi.mock("../../api/dashboard", () => ({ getDashboardSummary: vi.fn() }));
vi.mock("./dashboard-charts", () => ({
  DashboardCharts: () => <p>Özet grafikleri</p>,
}));
// Render the existing dashboard too, so hiding its indicators is a regression.
vi.mock("../../hooks/use-teams", () => ({
  useTeams: () => ({ data: { total: 4 }, isError: false }),
}));
vi.mock("../../hooks/use-workforce-users", () => ({
  useWorkforceUsers: () => ({ data: { total: 50 }, isError: false }),
}));
vi.mock("../../api/shifts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/shifts")>();
  return {
    ...actual,
    useWeek: () => ({ data: [], isPending: false, isError: false }),
  };
});
vi.mock("../../work-orders/work-orders.api", () => ({
  listKey: (filters: { status: string[] }) => [
    "old-dashboard-orders",
    ...filters.status,
  ],
  listWorkOrders: async () => ({ total: 2, data: [] }),
}));
vi.mock("../../analytics/failure-analysis-section", () => ({
  DashboardFailureAnalysis: () => <p>Arıza ve çözüm analizi</p>,
}));
const summary = {
  openWorkOrders: 3,
  overdueWorkOrders: 2,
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
it("altı kart, doğru filtreli bağlantılar ve Türkiye güncelleme saati", async () => {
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
  expect(screen.getByText("İş emirlerinin durumu")).toBeTruthy();
  expect(screen.getByText("Haftalık vardiya dağılımı")).toBeTruthy();
  expect(screen.getByText("Organizasyon")).toBeTruthy();
  expect(screen.getByText("Arıza ve çözüm analizi")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: /Bu haftaki vardiyalar/ }),
  ).toHaveProperty("href", expect.stringContaining("/shifts"));
  expect(await screen.findByText("Özet grafikleri")).toBeTruthy();
});
it("yüklenirken skeleton, hata durumunda açıklama", async () => {
  vi.mocked(getDashboardSummary).mockRejectedValue(new Error("offline"));
  setup();
  expect(
    screen.getByRole("status", { name: "Ana sayfa özeti yükleniyor" }),
  ).toBeTruthy();
  expect(await screen.findByText("Ana sayfa özeti yüklenemedi")).toBeTruthy();
  expect(screen.getByText("Haftalık vardiya dağılımı")).toBeTruthy();
  expect(screen.getByText("Arıza ve çözüm analizi")).toBeTruthy();
});
