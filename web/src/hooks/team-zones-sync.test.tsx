import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useZones } from "./use-zones";
import { useDeleteTeam, useUpdateTeam } from "./use-teams";
const api = vi.hoisted(() => ({
  zones: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("../api/zones.api", async (original) => ({
  ...(await original<typeof import("../api/zones.api")>()),
  getZones: api.zones,
}));
vi.mock("../api/teams.api", async (original) => ({
  ...(await original<typeof import("../api/teams.api")>()),
  updateTeam: api.update,
  deleteTeam: api.remove,
}));
let client: QueryClient, rows: { teamId: number; teamName: string }[];
function setup() {
  client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  return renderHook(
    () => ({
      zones: useZones(),
      update: useUpdateTeam(),
      remove: useDeleteTeam(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  rows = [{ teamId: 7, teamName: "Eski Ad" }];
  api.zones.mockImplementation(async () => rows);
  api.update.mockImplementation(
    async (_id: number, payload: { name: string }) => {
      rows = [{ teamId: 7, teamName: payload.name }];
      return { id: 7, name: payload.name };
    },
  );
  api.remove.mockImplementation(async () => {
    rows = [];
  });
});
afterEach(() => {
  cleanup();
  client?.clear();
});
describe("Ekip değişiklikleri ile bölge önbelleğinin tutarlılığı", () => {
  it("ekip yeniden adlandırılınca aktif bölge katmanı yeni adı alır", async () => {
    const { result, unmount } = setup();
    await waitFor(() => expect(result.current.zones.isSuccess).toBe(true));
    await act(async () => {
      await result.current.update.mutateAsync({
        id: 7,
        payload: { name: "Yeni Ad" },
      });
    });
    await waitFor(() =>
      expect(result.current.zones.data?.[0].teamName).toBe("Yeni Ad"),
    );
    unmount();
  });
  it("ekip silinince aktif bölge katmanı ve iş emri bölge bilgisi geçersizleştirilir", async () => {
    const { result, unmount } = setup();
    await waitFor(() => expect(result.current.zones.isSuccess).toBe(true));
    client.setQueryData(["work-orders", 18], {
      id: 18,
      zone: { teamId: 7, teamName: "Eski Ad" },
    });
    await act(async () => {
      await result.current.remove.mutateAsync(7);
    });
    await waitFor(() => expect(result.current.zones.data).toEqual([]));
    expect(client.getQueryState(["work-orders", 18])?.isInvalidated).toBe(true);
    unmount();
  });
});
