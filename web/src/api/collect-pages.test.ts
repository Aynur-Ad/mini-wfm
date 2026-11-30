import { describe, expect, it, vi } from "vitest";
import { collectPages } from "./collect-pages";
describe("Paginated table data", () => {
  it("loads all pages, deduplicates overlapping IDs and keeps the latest record", async () => {
    const fetch = vi.fn(async (page: number) => ({
      data:
        page === 1
          ? [
              { id: 1, name: "old" },
              { id: 2, name: "two" },
            ]
          : [
              { id: 2, name: "updated" },
              { id: 3, name: "three" },
            ],
      page,
      limit: 2,
      total: 4,
    }));
    expect(await collectPages(fetch, 2)).toEqual([
      { id: 1, name: "old" },
      { id: 2, name: "updated" },
      { id: 3, name: "three" },
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("rejects a partial load so filters never claim an incomplete total", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: 1 }], total: 2, page: 1, limit: 1 })
      .mockRejectedValueOnce(new Error("offline"));
    await expect(collectPages(fetch, 1)).rejects.toThrow("offline");
  });
});
