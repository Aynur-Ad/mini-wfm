import { describe, expect, it } from "vitest";
import { filterRecords, isFiltered } from "./table-view";
import type { FieldSpec } from "./table-view";

const rows = Array.from({ length: 121 }, (_, i) => ({
  id: i + 1,
  name: i === 120 ? "İnci Kaya" : i === 119 ? "Işıl Ada" : "Personel " + i,
  status: i % 2 ? "active" : "inactive",
  date: i === 120 ? "2026-11-30T23:59:59" : "2026-11-29T08:00:00",
  count: i,
  phone: i === 0 ? null : String(i),
}));
type Row = (typeof rows)[number];
const fields: FieldSpec<Row>[] = [
  { key: "name", label: "Name", kind: "text", value: (r) => r.name },
  { key: "status", label: "Status", kind: "select", value: (r) => r.status },
  { key: "date", label: "Date", kind: "date", value: (r) => r.date },
  { key: "count", label: "Count", kind: "number", value: (r) => r.count },
  { key: "phone", label: "Phone", kind: "text", value: (r) => r.phone },
];
describe("Complete table result", () => {
  it("treats an explicit empty selection as no rows and an unset selection as all rows", () => {
    expect(isFiltered({ values: [] })).toBe(true);
    expect(isFiltered({ values: undefined })).toBe(false);
    expect(
      filterRecords(
        rows,
        fields,
        { status: { values: [] } },
        undefined,
        "",
        [],
        "tr",
      ),
    ).toHaveLength(0);
    expect(
      filterRecords(
        rows,
        fields,
        { status: { values: undefined } },
        undefined,
        "",
        [],
        "tr",
      ),
    ).toHaveLength(121);
  });
  it("ignores sorting requests on free-text columns marked as unsortable", () => {
    const unsortable = fields.map((field) => ({ ...field, sortable: false }));
    expect(
      filterRecords(
        rows,
        unsortable,
        {},
        { key: "name", direction: "desc" },
        "",
        [],
        "tr",
      ).map((row) => row.id),
    ).toEqual(rows.map((row) => row.id));
  });

  it("finds a Turkish case-insensitive match beyond the first API page", () => {
    expect(
      filterRecords(rows, fields, {}, undefined, "inci", ["name"], "tr").map(
        (r) => r.id,
      ),
    ).toEqual([121]);
    expect(
      filterRecords(rows, fields, {}, undefined, "ışıl", ["name"], "tr").map(
        (r) => r.id,
      ),
    ).toEqual([120]);
  });
  it("combines range and multi-select filters across all results before pagination", () => {
    const result = filterRecords(
      rows,
      fields,
      { count: { min: 110, max: 120 }, status: { values: ["inactive"] } },
      undefined,
      "",
      [],
      "tr",
    );
    expect(result.map((r) => r.id)).toEqual([111, 113, 115, 117, 119, 121]);
  });
  it("includes the entire selected end date and rejects dates outside it", () => {
    expect(
      filterRecords(
        rows,
        fields,
        { date: { from: "2026-11-30", to: "2026-11-30" } },
        undefined,
        "",
        [],
        "tr",
      ).map((r) => r.id),
    ).toEqual([121]);
  });
  it("sorts numeric ranges without mutating cached records and keeps empty values last", () => {
    const result = filterRecords(
      rows,
      fields,
      {},
      { key: "count", direction: "desc" },
      "",
      [],
      "tr",
    );
    expect(result[0].id).toBe(121);
    expect(rows[0].id).toBe(1);
    for (const direction of ["asc", "desc"] as const)
      expect(
        filterRecords(
          rows,
          fields,
          {},
          { key: "phone", direction },
          "",
          [],
          "tr",
        ).at(-1)?.id,
      ).toBe(1);
  });
  it("supports exact zero and clears empty filters without excluding rows", () => {
    expect(
      filterRecords(
        rows,
        fields,
        { count: { min: 0, max: 0 } },
        undefined,
        "",
        [],
        "tr",
      ),
    ).toHaveLength(1);
    expect(
      filterRecords(
        rows,
        fields,
        { status: {}, name: { text: "" } },
        undefined,
        "",
        [],
        "tr",
      ),
    ).toHaveLength(121);
  });
});
