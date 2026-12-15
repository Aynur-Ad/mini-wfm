import { describe, it, expect } from "vitest";
import { leaveFilters } from "./leaves.api";
import { leaveActions } from "./leave-policy";
describe("leave navigation and actions", () => {
  it("restores filters and dashboard day links", () => {
    expect(leaveFilters(new URLSearchParams("onDate=2026-12-14"))).toEqual({
      page: 1,
      status: "APPROVED",
      from: "2026-12-14",
      to: "2026-12-14",
      workforceUserId: undefined,
    });
    expect(
      leaveFilters(
        new URLSearchParams(
          "status=PENDING&page=2&workforceUserId=9&from=2026-12-14&to=2026-12-18",
        ),
      ).page,
    ).toBe(2);
    expect(
      leaveFilters(new URLSearchParams("workforceUserId=9"), 7).workforceUserId,
    ).toBe(7);
  });
  it("hides approval for planner and all actions for viewer", () => {
    const row = { status: "PENDING" as const, startDate: "2026-12-20" };
    expect(leaveActions("ADMIN", row)).toEqual(["approve", "reject", "cancel"]);
    expect(leaveActions("PLANNER", row)).toEqual(["cancel"]);
    expect(leaveActions("VIEWER", row)).toEqual([]);
    expect(
      leaveActions("ADMIN", { ...row, status: "APPROVED" }, "2026-12-20"),
    ).toEqual([]);
  });
});
