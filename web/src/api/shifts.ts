import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { http } from "./http";
import type { WorkforceUser } from "../types";

import { getWorkforceUsers } from "./workforce-users.api";

export interface Shift {
  id: number;
  workforceUserId: number;
  startAt: string;
  endAt: string;
  note: string | null;
  workforceUser: Pick<WorkforceUser, "id" | "firstName" | "lastName" | "team">;
}
export interface RotationPlan {
  assignments: {
    workforceUserId: number;
    registrationNumber: string;
    slot: string;
    date: string;
    startAt: string;
    endAt: string;
  }[];
  unfilled: {
    date: string;
    slot: string;
    missing: number;
    reasonCodes: string[];
  }[];
  applied: boolean;
}
export function monday(date: Dayjs = dayjs()) {
  return date.startOf("day").subtract((date.day() + 6) % 7, "day");
}
export async function getShiftsRange(
  start: Dayjs,
  end: Dayjs,
  teamId?: number,
  signal?: AbortSignal,
) {
  // The API accepts at most 31 days per request. Merge overlapping night shifts once.
  const intervals: { from: string; to: string }[] = [];
  const maximum = 31 * 24 * 60 * 60 * 1000;
  for (let from = start.valueOf(); from < end.valueOf(); from += maximum)
    intervals.push({
      from: new Date(from).toISOString(),
      to: new Date(Math.min(from + maximum, end.valueOf())).toISOString(),
    });
  const chunks = await Promise.all(
    intervals.map((range) =>
      http.get<Shift[]>("/shifts", { params: { ...range, teamId }, signal }),
    ),
  );
  return [
    ...new Map(
      chunks
        .flatMap((response) => response.data)
        .map((shift) => [shift.id, shift]),
    ).values(),
  ].sort(
    (a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.id - b.id,
  );
}
export function useShiftsRange(start: Dayjs, end: Dayjs, teamId?: number) {
  const params = { from: start.toISOString(), to: end.toISOString(), teamId };
  return useQuery({
    queryKey: ["shifts", params],
    queryFn: ({ signal }) => getShiftsRange(start, end, teamId, signal),
  });
}
export function useWeek(start: Dayjs, teamId?: number) {
  return useShiftsRange(start, start.add(7, "day"), teamId);
}
export async function allPeople() {
  const people: WorkforceUser[] = [];
  for (let page = 1; ; page++) {
    const result = await getWorkforceUsers({ page, limit: 100 });
    people.push(...result.data);
    if (!result.data.length || people.length >= result.total) return people;
  }
}
