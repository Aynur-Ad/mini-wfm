import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getWorkOrderMap } from "../api/work-order-map";
import type {
  WorkOrderMapFilters,
  WorkOrderMapResponse,
} from "../api/work-order-map";
import { useWorkOrderMap } from "./use-work-order-map";
import type { MapBounds } from "../components/map/map-bounds";

vi.mock("../api/work-order-map", () => ({ getWorkOrderMap: vi.fn() }));
const getMap = vi.mocked(getWorkOrderMap);
const empty: WorkOrderMapResponse = { items: [], truncated: false };
const first: MapBounds = [28.9, 40.9, 29.1, 41.1];
const second: MapBounds = [29.1, 40.9, 29.3, 41.1];

function setup(bounds: MapBounds | null = first) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(
    ({
      area,
      filters,
    }: {
      area: MapBounds | null;
      filters?: WorkOrderMapFilters;
    }) => useWorkOrderMap(area, filters),
    {
      wrapper,
      initialProps: { area: bounds } as {
        area: MapBounds | null;
        filters?: WorkOrderMapFilters;
      },
    },
  );
  return { ...hook, client };
}
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
afterEach(() => vi.useRealTimers());

describe("viewport queries", () => {
  it("debounces repeated moveend events into one request after 300 ms", async () => {
    vi.useFakeTimers();
    getMap.mockResolvedValue(empty);
    const hook = setup();
    await advance(200);
    hook.rerender({ area: second });
    await advance(299);
    expect(getMap).not.toHaveBeenCalled();
    await advance(1);
    expect(getMap).toHaveBeenCalledTimes(1);
    expect(getMap.mock.calls[0][0]).toBe("29.100,40.900,29.300,41.100");
    hook.unmount();
    hook.client.clear();
  });

  it("cancels the pending request when movement resumes and on unmount", async () => {
    vi.useFakeTimers();
    const hook = setup();
    await advance(200);
    hook.rerender({ area: null });
    await advance(400);
    expect(getMap).not.toHaveBeenCalled();
    hook.rerender({ area: second });
    await advance(200);
    hook.unmount();
    await advance(500);
    expect(getMap).not.toHaveBeenCalled();
    hook.client.clear();
  });

  it("reuses a previous rounded area, including after remount, without another request", async () => {
    getMap.mockResolvedValue(empty);
    const hook = setup();
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    hook.rerender({ area: second });
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    hook.rerender({ area: first });
    await waitFor(() => expect(hook.result.current.isDebouncing).toBe(false));
    expect(hook.result.current.data).toEqual(empty);
    expect(getMap).toHaveBeenCalledTimes(2);
    hook.unmount();
    const again = renderHook(() => useWorkOrderMap(first), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={hook.client}>
          {children}
        </QueryClientProvider>
      ),
    });
    await waitFor(() => expect(again.result.current.data).toEqual(empty));
    expect(getMap).toHaveBeenCalledTimes(2);
    again.unmount();
    hook.client.clear();
  });

  it("does not query oversized or unsupported areas", async () => {
    vi.useFakeTimers();
    const hook = setup([28, 40, 30, 41]);
    await advance(500);
    expect(hook.result.current.area.kind).toBe("too-large");
    hook.rerender({ area: [10, 40, 10.5, 40.5] });
    await advance(500);
    expect(hook.result.current.area.kind).toBe("outside");
    expect(getMap).not.toHaveBeenCalled();
    hook.unmount();
    hook.client.clear();
  });

  it("keeps late responses separate from the current area and supports explicit refresh", async () => {
    let finish!: (value: WorkOrderMapResponse) => void;
    getMap
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(empty);
    const hook = setup();
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(1));
    const oldSignal = getMap.mock.calls[0][1];
    hook.rerender({ area: second });
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    expect(oldSignal?.aborted).toBe(true);
    await act(async () => finish({ items: [], truncated: true }));
    expect(hook.result.current.data?.truncated).toBe(false);
    await act(async () => {
      await hook.result.current.refetch();
    });
    expect(getMap).toHaveBeenCalledTimes(3);
    hook.unmount();
    hook.client.clear();
  });
  it("separates filtered results, reuses filter caches and retains pins while moving", async () => {
    const high = { items: [], truncated: true };
    getMap
      .mockResolvedValueOnce(empty)
      .mockResolvedValueOnce(high)
      .mockResolvedValue(empty);
    const hook = setup();
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    hook.rerender({
      area: first,
      filters: { priority: "HIGH", status: ["ASSIGNED", "OPEN"] },
    });
    await waitFor(() => expect(hook.result.current.data).toEqual(high));
    expect(getMap.mock.calls[1][2]).toEqual({
      priority: "HIGH",
      status: ["OPEN", "ASSIGNED"],
    });
    hook.rerender({ area: first, filters: { priority: "LOW" } });
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    expect(getMap).toHaveBeenCalledTimes(3);
    hook.rerender({
      area: first,
      filters: { priority: "HIGH", status: ["OPEN", "ASSIGNED"] },
    });
    await waitFor(() => expect(hook.result.current.data).toEqual(high));
    expect(getMap).toHaveBeenCalledTimes(3);
    hook.rerender({
      area: null,
      filters: { priority: "HIGH", status: ["OPEN", "ASSIGNED"] },
    });
    expect(hook.result.current.data).toBeUndefined();
    expect(hook.result.current.layerData).toEqual(high);
    hook.unmount();
    hook.client.clear();
  });
});
