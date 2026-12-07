import { describe, expect, it, vi } from "vitest";
import { http } from "./http";
import { getWorkOrderMap } from "./work-order-map";

vi.mock("./http", () => ({ http: { get: vi.fn() } }));

describe("map API", () => {
  it("sends bbox and cancellation through the shared authenticated HTTP client", async () => {
    const data = { items: [], truncated: true };
    vi.mocked(http.get).mockResolvedValue({ data });
    const signal = new AbortController().signal;
    expect(await getWorkOrderMap("28.900,40.900,29.100,41.100", signal)).toBe(
      data,
    );
    expect(http.get).toHaveBeenCalledWith("/work-orders/map", {
      params: { bbox: "28.900,40.900,29.100,41.100" },
      signal,
    });
  });
});
