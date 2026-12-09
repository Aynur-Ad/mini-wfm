import { describe, expect, it } from "vitest";
import {
  normalizedMapFilters,
  readMapFilters,
  writeMapFilters,
} from "./map-filters";
import { workOrderMapKey } from "../hooks/use-work-order-map";

describe("map URL filters", () => {
  it("reads valid shared filters and ignores invalid values and duplicate statuses", () => {
    expect(
      readMapFilters(
        new URLSearchParams(
          "status=ASSIGNED&status=OPEN&status=BAD&status=OPEN&priority=URGENT&teamId=7&overdue=true",
        ),
      ),
    ).toEqual({
      status: ["OPEN", "ASSIGNED"],
      priority: "URGENT",
      teamId: 7,
      overdue: true,
    });
    for (const query of [
      "teamId=-1",
      "teamId=Infinity",
      "teamId=9007199254740992",
      "teamId=0",
      "priority=INVALID&status=INVALID&overdue=false",
    ])
      expect(readMapFilters(new URLSearchParams(query))).toEqual({});
  });
  it("clears only map filters and round-trips a shareable URL", () => {
    const original = new URLSearchParams(
      "source=demo&status=OPEN&priority=HIGH&teamId=7&overdue=true",
    );
    expect(writeMapFilters(original, {}).toString()).toBe("source=demo");
    const filters = {
      status: ["COMPLETED", "OPEN"] as const,
      priority: "LOW" as const,
      teamId: 4,
    };
    expect(
      readMapFilters(
        writeMapFilters(original, { ...filters, status: [...filters.status] }),
      ),
    ).toEqual({ status: ["OPEN", "COMPLETED"], priority: "LOW", teamId: 4 });
    expect(original.get("priority")).toBe("HIGH");
  });
  it("shares cache entries for reordered filters and separates different filters", () => {
    expect(
      workOrderMapKey("28,40,29,41", { status: ["OPEN", "ASSIGNED"] }),
    ).toEqual(
      workOrderMapKey("28,40,29,41", {
        status: ["ASSIGNED", "OPEN", "OPEN"],
        overdue: false,
      }),
    );
    expect(workOrderMapKey("28,40,29,41", { priority: "LOW" })).not.toEqual(
      workOrderMapKey("28,40,29,41", { priority: "URGENT" }),
    );
    expect(normalizedMapFilters({ status: [], overdue: false })).toEqual({});
  });
  it("iptal durumunu eski URL, yeni URL ve sorgu önbelleği filtrelerinden çıkarır", () => {
    expect(
      readMapFilters(new URLSearchParams("status=CANCELLED&status=OPEN")),
    ).toEqual({ status: ["OPEN"] });
    expect(readMapFilters(new URLSearchParams("status=CANCELLED"))).toEqual({});
    expect(
      writeMapFilters(new URLSearchParams(), {
        status: ["CANCELLED", "COMPLETED"],
      }).getAll("status"),
    ).toEqual(["COMPLETED"]);
    expect(normalizedMapFilters({ status: ["CANCELLED", "OPEN"] })).toEqual({
      status: ["OPEN"],
    });
  });
});
