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
      params: new URLSearchParams({ bbox: "28.900,40.900,29.100,41.100" }),
      signal,
    });
  });
  it("sends repeated status parameters and the other filters in the API format", async () => {
    vi.mocked(http.get).mockResolvedValue({
      data: { items: [], truncated: false },
    });
    await getWorkOrderMap("28.9,40.9,29.1,41.1", undefined, {
      status: ["OPEN", "ASSIGNED"],
      priority: "URGENT",
      teamId: 7,
      overdue: true,
    });
    const params = vi.mocked(http.get).mock.calls[0][1]!
      .params as URLSearchParams;
    expect(params.getAll("status")).toEqual(["OPEN", "ASSIGNED"]);
    expect(params.get("priority")).toBe("URGENT");
    expect(params.get("teamId")).toBe("7");
    expect(params.get("overdue")).toBe("true");
  });
});
