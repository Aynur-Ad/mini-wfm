import { expect, it, vi } from "vitest";
import { http } from "./http";
import { getLiveStaff, getNearbyStaff } from "./live-staff.api";
vi.mock("./http", () => ({ http: { get: vi.fn() } }));
it("canlı ekip filtresini ve iptal sinyalini ortak istemciye iletir", async () => {
  const signal = new AbortController().signal;
  vi.mocked(http.get).mockResolvedValue({ data: [] });
  expect(await getLiveStaff(7, signal)).toEqual([]);
  expect(http.get).toHaveBeenCalledWith("/live/locations", {
    params: { teamId: 7 },
    signal,
  });
});
it("filtresiz liste ve 5 km yakınlık sözleşmesi", async () => {
  vi.mocked(http.get).mockResolvedValue({ data: [] });
  await getLiveStaff();
  await getNearbyStaff(18);
  expect(http.get).toHaveBeenCalledWith("/live/locations", {
    params: {},
    signal: undefined,
  });
  expect(http.get).toHaveBeenCalledWith("/work-orders/18/nearby-staff", {
    params: { radius: 5000 },
    signal: undefined,
  });
});
