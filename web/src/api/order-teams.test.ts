import { beforeEach, describe, expect, it, vi } from "vitest";
import { http } from "./http";
import {
  getActiveOrderTeams,
  getOrderTeams,
} from "../work-orders/work-orders.api";

vi.mock("./http", () => ({ http: { get: vi.fn() } }));
const get = vi.mocked(http.get);
beforeEach(() => vi.resetAllMocks());

describe("assignment team queries", () => {
  it("requests every page with isActive=true and forwards cancellation", async () => {
    const first = Array.from({ length: 100 }, (_, i) => ({
      id: i + 1,
      isActive: true,
    }));
    const last = { id: 101, isActive: true };
    get
      .mockResolvedValueOnce({ data: { data: first, total: 101 } })
      .mockResolvedValueOnce({ data: { data: [last], total: 101 } });
    const signal = new AbortController().signal;
    expect(await getActiveOrderTeams(signal)).toEqual([...first, last]);
    expect(get).toHaveBeenNthCalledWith(1, "/teams", {
      params: { page: 1, limit: 100, isActive: true, hasActiveMembers: true },
      signal,
    });
    expect(get).toHaveBeenNthCalledWith(2, "/teams", {
      params: { page: 2, limit: 100, isActive: true, hasActiveMembers: true },
      signal,
    });
  });

  it("keeps inactive teams available to history and calendar filters", async () => {
    const rows = [
      { id: 1, isActive: true },
      { id: 2, isActive: false },
    ];
    get.mockResolvedValue({ data: { data: rows, total: 2 } });
    expect(await getOrderTeams()).toEqual(rows);
    expect(get).toHaveBeenCalledWith("/teams", {
      params: { page: 1, limit: 100 },
      signal: undefined,
    });
  });

  it("rejects the entire list if a later page fails", async () => {
    get
      .mockResolvedValueOnce({ data: { data: [{ id: 1 }], total: 101 } })
      .mockRejectedValueOnce(new Error("offline"));
    await expect(getActiveOrderTeams()).rejects.toThrow("offline");
  });
});
