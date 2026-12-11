import type { FaultCodeField } from "../work-orders/fault-codes";
export interface FailureAnalysisRow {
  faultCodeVersion: string;
  reasonCode: string | null;
  causeCode: string | null;
  rootCauseCode: string | null;
  resolutionCode: string | null;
  count: number;
  timedCount: number;
  completedCount: number;
  averageMinutes: number | null;
}
export interface Distribution {
  memberKeys?: string[];
  key: string;
  code: string | null;
  version: string;
  count: number;
  timedCount: number;
  averageMinutes: number | null;
}
export const normalizeAnalysisCode = (
  code: string | null | undefined,
): string | null => (typeof code === "string" ? code.trim() || null : null);
export const identity = (version: string, value: string | null | undefined) => {
  const code = normalizeAnalysisCode(value);
  // Missing codes have no catalogue meaning; genuine codes retain their version.
  return JSON.stringify(code === null ? [null, null] : [version, code]);
};
export function distribution(
  rows: readonly FailureAnalysisRow[],
  field: FaultCodeField,
): Distribution[] {
  const groups = new Map<string, Distribution & { totalMinutes: number }>();
  for (const row of rows) {
    const code = normalizeAnalysisCode(row[field]),
      key = identity(row.faultCodeVersion, code);
    const item = groups.get(key) ?? {
      key,
      code,
      version: code === null ? "" : row.faultCodeVersion,
      count: 0,
      timedCount: 0,
      averageMinutes: null,
      totalMinutes: 0,
    };
    item.count += row.count;
    if (
      row.averageMinutes !== null &&
      Number.isFinite(row.averageMinutes) &&
      row.averageMinutes >= 0 &&
      row.timedCount > 0
    ) {
      item.totalMinutes += row.averageMinutes * row.timedCount;
      item.timedCount += row.timedCount;
    }
    groups.set(key, item);
  }
  return [...groups.values()]
    .map(({ totalMinutes, ...item }) => ({
      ...item,
      averageMinutes: item.timedCount ? totalMinutes / item.timedCount : null,
    }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}
export function analysisTotals(rows: readonly FailureAnalysisRow[]) {
  let count = 0,
    timedCount = 0,
    minutes = 0,
    completed = 0;
  for (const row of rows) {
    count += row.count;
    completed += row.completedCount;
    if (row.averageMinutes !== null && row.timedCount > 0) {
      timedCount += row.timedCount;
      minutes += row.averageMinutes * row.timedCount;
    }
  }
  return {
    count,
    completed,
    timedCount,
    averageMinutes: timedCount ? minutes / timedCount : null,
  };
}
export function largestSlices(
  items: Distribution[],
  limit = 6,
): Distribution[] {
  if (items.length <= limit) return items;
  const rest = items.slice(limit - 1),
    count = rest.reduce((sum, x) => sum + x.count, 0);
  return [
    ...items.slice(0, limit - 1),
    {
      key: "other",
      memberKeys: rest.flatMap((item) => item.memberKeys ?? [item.key]),
      code: null,
      version: "other",
      count,
      timedCount: 0,
      averageMinutes: null,
    },
  ];
}

export const analysisColors = [
  "#134e4a",
  "#23877b",
  "#527e9e",
  "#879f63",
  "#b38958",
  "#867498",
  "#667e86",
];
