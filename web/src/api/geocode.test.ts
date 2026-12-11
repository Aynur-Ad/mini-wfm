import { describe, expect, it, vi } from "vitest";
import { http } from "./http";
import { geocodeAddress } from "./geocode";
vi.mock("./http", () => ({ http: { get: vi.fn() } }));

describe("geocode API", () => {
  it("uses the authenticated API and propagates cancellation and source information", async () => {
    const data = {
      results: [
        { label: "Taksim, İstanbul", location: { lat: 41.037, lng: 28.9857 } },
      ],
      source: "cache",
    };
    vi.mocked(http.get).mockResolvedValue({ data });
    const signal = new AbortController().signal;
    expect(await geocodeAddress("  Taksim, İstanbul  ", signal)).toBe(data);
    expect(http.get).toHaveBeenCalledWith("/geo/geocode", {
      params: { q: "Taksim, İstanbul" },
      signal,
    });
  });
});
