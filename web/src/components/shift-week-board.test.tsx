import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import dayjs from "dayjs";
import { ShiftWeekBoard } from "./shift-week-board";

describe("calendar empty state", () => {
  it.each([
    ["day", "Seçili gün için planlanmış vardiya bulunamadı."],
    ["week", "Seçili hafta için planlanmış vardiya bulunamadı."],
    ["month", "Seçili ay için planlanmış vardiya bulunamadı."],
  ] as const)("uses the %s period in the message", (period, message) => {
    const count = period === "day" ? 1 : period === "month" ? 31 : 7;
    render(
      <ShiftWeekBoard
        days={Array.from({ length: count }, (_, i) =>
          dayjs("2026-12-01").add(i, "day"),
        )}
        period={period}
        people={[]}
        shifts={[]}
        view="agenda"
        setView={() => {}}
      />,
    );
    expect(screen.getByText(message)).toBeTruthy();
  });
});
