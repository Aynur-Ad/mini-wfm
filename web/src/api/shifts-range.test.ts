import { afterEach, expect, it, vi } from "vitest";
import dayjs from "dayjs";
import { http } from "./http";
import { getShiftsRange } from "./shifts";

afterEach(() => vi.restoreAllMocks());
it("splits ranges longer than the API maximum and merges a night shift only once", async () => {
  const start = dayjs("2026-10-01T00:00:00Z"),
    end = start.add(31, "day").add(1, "hour");
  const get = vi
    .spyOn(http, "get")
    .mockResolvedValue({ data: [{ id: 7, startAt: start.toISOString() }] });
  const result = await getShiftsRange(start, end);
  expect(get).toHaveBeenCalledTimes(2);
  expect(result).toHaveLength(1);
  for (const [, config] of get.mock.calls) {
    const { from, to } = config?.params as { from: string; to: string };
    expect(Date.parse(to) - Date.parse(from)).toBeLessThanOrEqual(
      31 * 86400000,
    );
  }
});
