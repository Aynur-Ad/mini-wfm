import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { minutesInRange, duration } from "./shift-time";
import { useDetailTab } from "./use-detail-tab";
import { Timesheet, Schedule } from "./schedule";
import { TeamOrders } from "./team-orders";
import type { Shift } from "../api/shifts";

const get = vi.hoisted(() => vi.fn());
vi.mock("../api/http", () => ({ http: { get } }));
function show(node: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <MemoryRouter initialEntries={["/teams/7?tab=bad&status=PENDING"]}>
      <QueryClientProvider client={client}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}
function TabsProbe() {
  const { active, select } = useDetailTab(["members"]);
  const { search } = useLocation();
  return (
    <button
      onClick={() => select(active === "members" ? "overview" : "members")}
    >
      {active}
      {search}
    </button>
  );
}
beforeEach(() => get.mockReset());
describe("Kayıt detayları", () => {
  it("bilinmeyen sekmede genel bakışı açar ve diğer filtreleri korur", () => {
    show(<TabsProbe />);
    const btn = screen.getByRole("button");
    expect(btn.textContent).toMatch(/^overview/);
    fireEvent.click(btn);
    expect(btn.textContent).toBe("members?tab=members&status=PENDING");
    fireEvent.click(btn);
    expect(btn.textContent).toBe("overview?status=PENDING");
  });
  it("gece vardiyasını Türkiye saatiyle sadece seçilen güne düşen süre kadar sayar", () => {
    const shifts = [
      { startAt: "2026-12-17T20:00:00Z", endAt: "2026-12-18T03:30:00Z" },
      { startAt: "2026-12-18T21:00:00Z", endAt: "2026-12-19T04:00:00Z" },
    ] as Shift[];
    expect(duration(minutesInRange(shifts, "2026-12-18", "2026-12-18"))).toBe(
      "6:30",
    );
    expect(minutesInRange([], "2026-12-01", "2026-12-31")).toBe(0);
  });
  it("puantaj servisinin ondalık saatlerini dakika gibi dönüştürmez", async () => {
    get.mockResolvedValue({
      data: {
        days: [],
        totals: { total: 8.5, night: 1, weekend: 0, holiday: 0, overtime: 0 },
      },
    });
    show(<Timesheet id={12} />);
    expect(await screen.findByText("8,5 sa.")).toBeTruthy();
    expect(get.mock.calls[0][0]).toBe("/workforce-users/12/timesheet");
    expect(get.mock.calls[0][1].params.month).toMatch(/^202[67]-\d\d$/);
  });
  it("vardiya sorgusunda personel kimliğini ve takvim bağlantısını korur", async () => {
    get.mockResolvedValue({ data: [] });
    show(<Schedule personId={12} />);
    await screen.findByText("Bu aralıkta vardiya yok");
    expect(get.mock.calls[0][1].params.workforceUserId).toBe(12);
    expect(screen.getByRole("link").getAttribute("href")).toContain(
      "workforceUserId=12",
    );
  });
  it("gecikenler filtresi uygulanınca ekip kimliğini korur", async () => {
    get.mockResolvedValue({ data: { data: [], total: 0, page: 1, limit: 6 } });
    show(<TeamOrders id={7} />);
    await screen.findByText("İş emri bulunamadı");
    fireEvent.click(screen.getByRole("checkbox"));
    await waitFor(() =>
      expect(get.mock.calls.at(-1)?.[1].params.get("overdue")).toBe("true"),
    );
    expect(get.mock.calls.at(-1)?.[1].params.get("teamId")).toBe("7");
  });
});
