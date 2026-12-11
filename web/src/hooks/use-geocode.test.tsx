import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useGeocode } from "./use-geocode";
import { geocodeAddress } from "../api/geocode";
import type { GeocodeResponse } from "../api/geocode";
vi.mock("../api/geocode", () => ({ geocodeAddress: vi.fn() }));
const search = vi.mocked(geocodeAddress);
const empty: GeocodeResponse = { results: [], source: "cache" };
function setup(input = "") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const hook = renderHook(
    ({ input, enabled }: { input: string; enabled?: boolean }) =>
      useGeocode(input, enabled),
    {
      initialProps: { input } as { input: string; enabled?: boolean },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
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

describe("address suggestions", () => {
  it("waits for three characters and exactly 400 ms after the last change", async () => {
    vi.useFakeTimers();
    search.mockResolvedValue(empty);
    const hook = setup("ta");
    await advance(600);
    expect(search).not.toHaveBeenCalled();
    hook.rerender({ input: "tak" });
    await advance(300);
    hook.rerender({ input: "taksim" });
    await advance(399);
    expect(search).not.toHaveBeenCalled();
    await advance(1);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0][0]).toBe("taksim");
    hook.unmount();
    hook.client.clear();
  });
  it("hides stale results, cancels old requests and reuses previous normalized queries", async () => {
    let finish!: (value: GeocodeResponse) => void;
    search
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(empty);
    const hook = setup("taksim");
    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
    const signal = search.mock.calls[0][1];
    hook.rerender({ input: "kadıköy" });
    expect(hook.result.current.data).toBeUndefined();
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    expect(signal?.aborted).toBe(true);
    await act(async () =>
      finish({
        results: [{ label: "Eski sonuç", location: { lat: 41, lng: 29 } }],
        source: "provider",
      }),
    );
    expect(hook.result.current.data?.results).toEqual([]);
    hook.rerender({ input: "ankara" });
    await waitFor(() => expect(search).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    hook.rerender({ input: " KADIKÖY " });
    // Türkçe I -> ı normalizasyonu backend ile aynıdır.
    await waitFor(() => expect(hook.result.current.data).toEqual(empty));
    expect(search).toHaveBeenCalledTimes(3);
    hook.unmount();
    hook.client.clear();
  });
  it("does not request invalid, disabled or unmounted inputs", async () => {
    vi.useFakeTimers();
    search.mockResolvedValue(empty);
    const hook = setup("x".repeat(201));
    await advance(500);
    hook.rerender({ input: "taksim", enabled: false });
    await advance(500);
    expect(search).not.toHaveBeenCalled();
    hook.rerender({ input: "ankara" });
    await advance(399);
    hook.unmount();
    await advance(500);
    expect(search).not.toHaveBeenCalled();
    hook.client.clear();
  });
});
