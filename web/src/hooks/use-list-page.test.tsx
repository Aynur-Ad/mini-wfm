import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { getTeams } from "../api/teams.api";
import { getWorkforceUsers } from "../api/workforce-users.api";
import { listWorkOrders } from "../work-orders/work-orders.api";
import {
  useTeamPage,
  usePeoplePage,
  useWorkspaceOrders,
} from "./use-list-page";
import type { TableState } from "./use-table-view";
vi.mock("../api/teams.api", () => ({ getTeams: vi.fn() }));
vi.mock("../api/workforce-users.api", () => ({ getWorkforceUsers: vi.fn() }));
vi.mock("../work-orders/work-orders.api", () => ({ listWorkOrders: vi.fn() }));

const state: TableState = { page: 3, size: 20, search: "", filters: {} };
const result = { page: 3, limit: 20, total: 2000, data: [] };
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

it("ekip aramasında 400 ms bekler, her sayfa için tek istek gönderir", () => {
  vi.useFakeTimers();
  vi.mocked(getTeams).mockResolvedValue(result);
  const hook = renderHook((s: TableState) => useTeamPage(s), {
    initialProps: state,
    wrapper,
  });
  expect(getTeams).toHaveBeenCalledWith(
    expect.objectContaining({ page: 3, limit: 20 }),
    expect.anything(),
  );
  for (const search of ["s", "sa", "saha"])
    hook.rerender({ ...state, page: 1, search });
  act(() => vi.advanceTimersByTime(399));
  expect(getTeams).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(1));
  expect(getTeams).toHaveBeenCalledTimes(2);
  expect(getTeams).toHaveBeenLastCalledWith(
    expect.objectContaining({ page: 1, limit: 20, search: "saha" }),
    expect.anything(),
  );
  expect(getWorkforceUsers).not.toHaveBeenCalled();
});

it("personel sorgusu vardiya günü ve atanma filtresini aynı istekte gönderir", async () => {
  vi.mocked(getWorkforceUsers).mockResolvedValue(result);
  const hook = renderHook(
    () =>
      usePeoplePage(
        {
          ...state,
          filters: {
            team: { values: ["none", "7"] },
            shiftPlan: { values: ["planned"] },
          },
        },
        "2026-12-18",
      ),
    { wrapper },
  );
  await waitFor(() => expect(hook.result.current.data?.total).toBe(2000));
  expect(getWorkforceUsers).toHaveBeenCalledTimes(1);
  expect(
    JSON.parse(vi.mocked(getWorkforceUsers).mock.calls[0][0]!.table!),
  ).toMatchObject({
    shiftDay: "2026-12-18",
    teams: ["none", "7"],
    shiftPlan: ["planned"],
  });
});

it("iş emri kartları sunucu özetini korur, diğer sayfaları indirmez", async () => {
  vi.mocked(listWorkOrders).mockResolvedValue({
    ...result,
    summary: { inProgress: 250, overdue: 2000 },
  });
  const hook = renderHook(
    () =>
      useWorkspaceOrders(
        { ...state, filters: { priority: { values: ["HIGH", "URGENT"] } } },
        { overdue: true },
      ),
    { wrapper },
  );
  await waitFor(() =>
    expect(hook.result.current.data?.summary?.inProgress).toBe(250),
  );
  expect(listWorkOrders).toHaveBeenCalledTimes(1);
  expect(vi.mocked(listWorkOrders).mock.calls[0][0]).toMatchObject({
    page: 3,
    limit: 20,
    overdue: true,
    table: JSON.stringify({ priorities: ["HIGH", "URGENT"] }),
  });
});
