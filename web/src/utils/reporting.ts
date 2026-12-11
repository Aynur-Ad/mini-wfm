import type { TeamSummary } from "../api/operations";
import type { Status } from "../work-orders/work-orders";
export function validReportRange(from: string, to: string) {
  const span = Date.parse(to) - Date.parse(from);
  return Number.isFinite(span) && span > 0 && span <= 31 * 86400000;
}
export function summarizeTeams(rows: readonly TeamSummary[]) {
  const counts: Record<Status, number> = {
    OPEN: 0,
    ASSIGNED: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  let hours = 0,
    members = 0,
    overdue = 0;
  for (const row of rows) {
    for (const key of Object.keys(counts) as Status[])
      counts[key] += row.workOrderCounts[key];
    hours += row.totalShiftHours;
    members += row.activeMemberCount;
    overdue += row.overdueWorkOrderCount;
  }
  return {
    counts,
    hours,
    members,
    overdue,
    total: Object.values(counts).reduce((a, b) => a + b, 0),
  };
}
export function serializeCsv(rows: readonly (readonly unknown[])[]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            let text = String(value ?? "");
            if (/^\s*[=+\-@]/.test(text)) text = "'" + text;
            return '"' + text.replace(/"/g, '""') + '"';
          })
          .join(";"),
      )
      .join("\r\n")
  );
}
export function downloadCsv(
  filename: string,
  rows: readonly (readonly unknown[])[],
) {
  const url = URL.createObjectURL(
    new Blob([serializeCsv(rows)], { type: "text/csv;charset=utf-8;" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function notificationOrderCode(body: string) {
  return /\bIE-\d{4}-\d+\b/.exec(body)?.[0];
}
