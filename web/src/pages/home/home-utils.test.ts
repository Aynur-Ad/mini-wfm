import { expect, it } from "vitest";
import { chartDay, homeDay } from "./home-utils";
import { dashboardOrderFilters, validDay } from "../../utils/dashboard-filters";
it("gece yarısı Türkiye günü ve Pzt 14 Ara gösterimi", () => {
  expect(homeDay("2026-12-14T21:30:00Z")).toBe("2026-12-15");
  expect(chartDay("2026-12-14", "tr")).toBe("Pzt 14 Ara");
});
it("kart filtreleri URLden okunur; kötü ID ve geçersiz tarih kabul edilmez", () => {
  expect(
    dashboardOrderFilters(
      new URLSearchParams(
        "status=OPEN&status=ASSIGNED&overdue=true&teamId=7&completedOn=2026-12-15",
      ),
    ),
  ).toEqual({
    status: ["OPEN", "ASSIGNED"],
    overdue: true,
    teamId: 7,
    completedOn: "2026-12-15",
  });
  expect(
    dashboardOrderFilters(
      new URLSearchParams(
        "status=BAD&teamId=1%20OR%201=1&completedOn=2026-02-30",
      ),
    ),
  ).toEqual({});
  expect(validDay("2026-02-30")).toBe(false);
});
