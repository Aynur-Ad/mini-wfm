import type { Leave } from "./leaves.api";
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(
    new Date(),
  );
export function leaveActions(
  role: string | undefined,
  row: Pick<Leave, "status" | "startDate">,
  day = today(),
) {
  return role === "ADMIN"
    ? row.status === "PENDING"
      ? ["approve", "reject", "cancel"]
      : row.status === "APPROVED" && row.startDate > day
        ? ["cancel"]
        : []
    : role === "PLANNER" && row.status === "PENDING"
      ? ["cancel"]
      : [];
}
