import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { DashboardCharts } from "./dashboard-charts";
import type { DashboardSummary } from "../../api/dashboard";
vi.mock("@ant-design/charts", () => ({
  Line: ({ data }: { data: unknown }) => (
    <div data-testid="daily-chart">{JSON.stringify(data)}</div>
  ),
  Bar: ({ data }: { data: unknown }) => (
    <div data-testid="team-chart">{JSON.stringify(data)}</div>
  ),
}));
const summary: DashboardSummary = {
  openWorkOrders: 0,
  overdueWorkOrders: 0,
  urgentOpenWorkOrders: 0,
  unassignedOpenWorkOrders: 0,
  completedToday: 0,
  staffOnShiftToday: { count: 0, totalActive: 0 },
  pendingLeaves: 0,
  onLeaveToday: 0,
  generatedAt: "2026-12-15T11:00:00Z",
  byTeam: [],
  last7Days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(9 + i).padStart(2, "0")}`,
    opened: 0,
    completed: 0,
  })),
};
it("sıfır veride iki grafik boş durum gösterir", () => {
  render(
    <MemoryRouter>
      <DashboardCharts summary={summary} />
    </MemoryRouter>,
  );
  expect(
    screen.getByText("Son 7 gün için iş emri kaydı bulunmuyor."),
  ).toBeTruthy();
  expect(
    screen.getByText("Ekipler için açık iş emri bulunmuyor."),
  ).toBeTruthy();
  expect(screen.queryByTestId("daily-chart")).toBeNull();
});
it("son yedi günün sıfırlarını korur, ekip sayıları ve filtreli bağlantılar doğru taşınır", () => {
  render(
    <MemoryRouter>
      <DashboardCharts
        summary={{
          ...summary,
          last7Days: summary.last7Days.map((day, i) => ({
            ...day,
            opened: i === 5 ? 3 : 0,
          })),
          byTeam: [
            {
              teamId: 7,
              teamName: "Batı",
              openWorkOrders: 3,
              overdueWorkOrders: 2,
            },
          ],
        }}
      />
    </MemoryRouter>,
  );
  const days = JSON.parse(screen.getByTestId("daily-chart").textContent!);
  expect(days).toHaveLength(14);
  expect(days).toContainEqual({ day: "Pzt 14 Ara", type: "Açılan", count: 3 });
  expect(screen.getByTestId("team-chart").textContent).toContain("Batı");
  const teams = JSON.parse(screen.getByTestId("team-chart").textContent!);
  expect(teams).toEqual([
    { team: "Batı (#7)", type: "Açık iş emri", count: 3 },
    { team: "Batı (#7)", type: "Geciken", count: 2 },
  ]);
});
it("en fazla geciken ekibi önce gösterir ve ilk grafiği beş ekiple sınırlar", () => {
  const byTeam = Array.from({ length: 7 }, (_, i) => ({
    teamId: i + 1,
    teamName: "Saha",
    openWorkOrders: 10,
    overdueWorkOrders: i,
  }));
  render(
    <MemoryRouter>
      <DashboardCharts summary={{ ...summary, byTeam }} />
    </MemoryRouter>,
  );
  const rows = JSON.parse(screen.getByTestId("team-chart").textContent!);
  expect(rows).toHaveLength(10);
  expect(rows[0].team).toBe("Saha (#7)");
  expect(byTeam[0].teamId).toBe(1);
});
