import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getLiveStaff } from "../api/live-staff.api";
import { useLiveStaff } from "./use-live-staff";
vi.mock("../api/live-staff.api", async (original) => ({
  ...(await original<typeof import("../api/live-staff.api")>()),
  getLiveStaff: vi.fn(),
}));
const api = vi.mocked(getLiveStaff);
let client: QueryClient;
function visible(value: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}
function setup(enabled = true, teamId?: number) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(
    ({ enabled, teamId }: { enabled: boolean; teamId?: number }) =>
      useLiveStaff(enabled, teamId),
    {
      initialProps: { enabled, teamId },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
}
const advance = async (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T12:00:00Z"));
  visible("visible");
  api.mockReset();
  api.mockResolvedValue([]);
});
afterEach(() => {
  client?.clear();
  vi.useRealTimers();
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  });
});
it("kapalıyken istek yapmaz; açılınca ve 10 saniyede bir çeker; kapatınca durur", async () => {
  const view = setup(false);
  await advance(20000);
  expect(api).not.toHaveBeenCalled();
  view.rerender({ enabled: true, teamId: undefined });
  await advance(0);
  expect(api).toHaveBeenCalledTimes(1);
  await advance(9999);
  expect(api).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(api).toHaveBeenCalledTimes(2);
  view.rerender({ enabled: false, teamId: undefined });
  await advance(30000);
  expect(api).toHaveBeenCalledTimes(2);
  view.unmount();
});
it("arka planda başlangıç ve yenileme yapmaz; sekmeye dönüşte güncel veriyi çeker", async () => {
  visible("hidden");
  const view = setup();
  await advance(20000);
  expect(api).not.toHaveBeenCalled();
  act(() => visible("visible"));
  await advance(0);
  expect(api).toHaveBeenCalledTimes(1);
  act(() => visible("hidden"));
  await advance(30000);
  expect(api).toHaveBeenCalledTimes(1);
  act(() => visible("visible"));
  await advance(0);
  expect(api).toHaveBeenCalledTimes(2);
  view.unmount();
});
it("ekip değişince eski pinleri göstermez; eski isteği ve unmount isteğini iptal eder", async () => {
  const signals: AbortSignal[] = [];
  api.mockImplementation((_team, signal) => {
    signals.push(signal!);
    return new Promise(() => {});
  });
  const view = setup(true, 7);
  await advance(0);
  expect(api.mock.calls[0][0]).toBe(7);
  view.rerender({ enabled: true, teamId: 8 });
  await advance(0);
  expect(signals[0].aborted).toBe(true);
  expect(api.mock.calls[1][0]).toBe(8);
  expect(view.result.current.items).toEqual([]);
  view.unmount();
  expect(signals[1].aborted).toBe(true);
});
it("hata sonrası bir sonraki turda toparlar", async () => {
  api.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([
    {
      id: 1,
      firstName: "Ayşe",
      lastName: "İnce",
      teamId: 7,
      teamName: "Batı",
      location: { lat: 41, lng: 29 },
      recordedAt: "2026-12-09T12:00:00Z",
    },
  ]);
  const view = setup();
  await advance(1);
  expect(view.result.current.isError).toBe(true);
  await advance(10000);
  expect(view.result.current.isError).toBe(false);
  expect(view.result.current.items).toHaveLength(1);
  view.unmount();
});

it("ağ hatası sürerken önbellekteki konum beş dakikada temizlenir", async () => {
  api
    .mockResolvedValueOnce([
      {
        id: 1,
        firstName: "Ayşe",
        lastName: "İnce",
        teamId: 7,
        teamName: "Batı",
        location: { lat: 41, lng: 29 },
        recordedAt: "2026-12-09T11:55:10Z",
      },
    ])
    .mockRejectedValue(new Error("offline"));
  const view = setup();
  await advance(1);
  expect(view.result.current.items).toHaveLength(1);
  await advance(10000);
  expect(view.result.current.isError).toBe(true);
  expect(view.result.current.items).toHaveLength(0);
  view.unmount();
});
