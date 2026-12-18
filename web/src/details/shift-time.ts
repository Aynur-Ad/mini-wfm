import dayjs from "dayjs";
import type { Shift } from "../api/shifts";
const iso = "YYYY-MM-DD";
export const midnight = (date: string) => date + "T00:00:00+03:00";
export const next = (day: string) => dayjs(day).add(1, "day").format(iso);
export function minutesInRange(rows: Shift[], from: string, to: string) {
  const start = Date.parse(midnight(from)),
    end = Date.parse(midnight(next(to)));
  return Math.round(
    rows.reduce(
      (sum, row) =>
        sum +
        Math.max(
          0,
          Math.min(end, Date.parse(row.endAt)) -
            Math.max(start, Date.parse(row.startAt)),
        ),
      0,
    ) / 60000,
  );
}
export function duration(min: number) {
  return Math.floor(min / 60) + ":" + String(min % 60).padStart(2, "0");
}
