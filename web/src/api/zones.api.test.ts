import { beforeEach, describe, expect, it, vi } from "vitest";
import { http } from "./http";
import {
  getZones,
  getTeamZone,
  putTeamZone,
  deleteTeamZone,
} from "./zones.api";
vi.mock("./http", () => ({
  http: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
beforeEach(() => vi.resetAllMocks());
describe("Bölge API istemcisi", () => {
  it("liste ve ekip bölgesi okumalarında iptal sinyalini taşır", async () => {
    const signal = new AbortController().signal;
    vi.mocked(http.get)
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: null });
    expect(await getZones(signal)).toEqual([]);
    expect(await getTeamZone(7, signal)).toBeNull();
    expect(http.get).toHaveBeenNthCalledWith(1, "/zones", { signal });
    expect(http.get).toHaveBeenNthCalledWith(2, "/teams/7/zone", { signal });
  });
  it("poligonu GeoJSON sırasıyla area gövdesinde PUT gönderir", async () => {
    const area = {
      type: "Polygon" as const,
      coordinates: [
        [
          [29, 41],
          [29.01, 41],
          [29.01, 41.01],
          [29, 41],
        ],
      ] as [number, number][][],
    };
    vi.mocked(http.put).mockResolvedValue({ data: { teamId: 7, area } });
    expect(await putTeamZone(7, area)).toEqual({ teamId: 7, area });
    expect(http.put).toHaveBeenCalledWith("/teams/7/zone", { area });
  });
  it("DELETE 204 yanıtını veri beklemeden işler", async () => {
    vi.mocked(http.delete).mockResolvedValue({ status: 204 });
    await deleteTeamZone(7);
    expect(http.delete).toHaveBeenCalledWith("/teams/7/zone");
  });
});
