import { midnight, next, minutesInRange, duration } from "./shift-time";
import dayjs from "dayjs";
import { useId, useState } from "react";
import { Button, DatePicker, Empty, Pagination, Select } from "antd";
import { useQuery } from "@tanstack/react-query";
import { http } from "../api/http";
import { monday, type Shift } from "../api/shifts";
import { ReturnLink } from "../components/return-link";
import type { TeamMember } from "../types";
import { Feedback, Metrics } from "./shared";
import { useLabels } from "./use-detail-tab";
import { usePageState } from "../navigation/use-page-state";

const iso = "YYYY-MM-DD";
function today() {
  return dayjs(
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(
      new Date(),
    ),
  );
}
function week() {
  const start = monday(today());
  return { from: start.format(iso), to: start.add(6, "day").format(iso) };
}
const time = (value: string) =>
  new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  }).format(new Date(value));
function useSchedule(
  from: string,
  to: string,
  teamId?: number,
  workforceUserId?: number,
) {
  const params = {
    from: midnight(from),
    to: midnight(next(to)),
    teamId,
    workforceUserId,
  };
  return useQuery({
    queryKey: ["shifts", "detail", params],
    queryFn: async ({ signal }) =>
      (await http.get<Shift[]>("/shifts", { params, signal })).data
        .slice()
        .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt)),
  });
}
export function PersonalSummary({
  id,
  pending,
  assigned,
}: {
  id: number;
  pending?: number;
  assigned: boolean;
}) {
  const l = useLabels(),
    { from, to } = week(),
    date = today().format(iso);
  const q = useSchedule(from, to, undefined, id);
  const shifts = q.data?.filter((row) => minutesInRange([row], date, date) > 0);
  return (
    <>
      <Metrics
        items={[
          [
            l("Bugünkü vardiya", "Today's shifts"),
            shifts
              ? shifts.length
                ? shifts
                    .map(
                      (s) =>
                        time(s.startAt).slice(-5) +
                        " – " +
                        time(s.endAt).slice(-5),
                    )
                    .join(", ")
                : l("Yok", "None")
              : "—",
          ],
          [
            l("Haftalık plan (sa:dk)", "Week planned (h:mm)"),
            q.data ? duration(minutesInRange(q.data, from, to)) : "—",
          ],
          [l("Bekleyen izin", "Pending leave"), pending ?? "—"],
          [
            l("Ekip durumu", "Team status"),
            assigned ? l("Atanmış", "Assigned") : l("Atanmamış", "Unassigned"),
          ],
        ]}
      />
      <Feedback query={q} />
    </>
  );
}
type Range = { from: string; to: string; page: number; person?: number };
export function Schedule({
  teamId,
  personId,
  members,
}: {
  teamId?: number;
  personId?: number;
  members?: TeamMember[];
}) {
  const l = useLabels();
  const rangeId = useId();
  const [range, set] = usePageState<Range>(
    "detail-shifts-" + (teamId ? "team" + teamId : "person" + personId),
    { ...week(), page: 1 },
  );
  const { from, to } = range,
    person =
      personId ??
      (members?.some((m) => m.id === range.person) ? range.person : undefined);
  const q = useSchedule(from, to, teamId, person);
  const rows = q.data ?? [],
    page = Math.min(range.page, Math.max(1, Math.ceil(rows.length / 8)));
  const url = new URLSearchParams({ date: from });
  if (teamId) url.set("teamId", String(teamId));
  if (person) url.set("workforceUserId", String(person));
  const day = today().format(iso);
  function change(patch: Partial<Range>) {
    set({ ...range, ...patch, page: 1 });
  }
  return (
    <>
      <div className="record-tools">
        <Button onClick={() => change({ from: day, to: day })}>
          {l("Bugün", "Today")}
        </Button>
        <Button onClick={() => change(week())}>
          {l("Bu hafta", "This week")}
        </Button>
        <Button
          onClick={() =>
            change({
              from: dayjs(day).subtract(7, "day").format(iso),
              to: dayjs(day).subtract(1, "day").format(iso),
            })
          }
        >
          {l("Son 7 gün", "Past 7 days")}
        </Button>
        <Button
          onClick={() =>
            change({
              from: next(day),
              to: dayjs(day).add(7, "day").format(iso),
            })
          }
        >
          {l("Gelecek 7 gün", "Next 7 days")}
        </Button>
        <label className="access-label" htmlFor={rangeId + "from"}>
          {l("Vardiya başlangıç tarihi", "Shift start date")}
        </label>
        <label className="access-label" htmlFor={rangeId + "to"}>
          {l("Vardiya bitiş tarihi", "Shift end date")}
        </label>
        <DatePicker.RangePicker
          id={{ start: rangeId + "from", end: rangeId + "to" }}
          allowClear={false}
          format="DD.MM.YYYY"
          value={[dayjs(from), dayjs(to)]}
          placeholder={[l("Başlangıç", "Start"), l("Bitiş", "End")]}
          disabledDate={(d, info) =>
            !!info.from && Math.abs(d.diff(info.from, "day")) > 30
          }
          onChange={(v) => {
            if (v?.[0] && v[1])
              change({ from: v[0].format(iso), to: v[1].format(iso) });
          }}
        />
        {members && (
          <Select
            aria-label={l("Personel", "Staff")}
            allowClear
            showSearch={{ optionFilterProp: "label" }}
            placeholder={l("Tüm personel", "All staff")}
            value={person}
            options={members.map((m) => ({
              value: m.id,
              label:
                m.firstName + " " + m.lastName + " · " + m.registrationNumber,
            }))}
            onChange={(v) => change({ person: v })}
          />
        )}
      </div>
      <div className="record-summary">
        <strong>
          {l("Planlanan süre", "Planned time")} ·{" "}
          {q.data ? duration(minutesInRange(rows, from, to)) : "—"}
        </strong>
        <ReturnLink to={"/shifts?" + url}>
          {l("Takvimde aç", "Open calendar")}
        </ReturnLink>
      </div>
      <p className="record-note">
        {l(
          "Türkiye saati · En fazla 31 gün. Toplama yalnızca seçilen aralıktaki süre dahildir. Takvim başlangıç gününde açılır.",
          "Türkiye time · Up to 31 days. Only time within the range counts. Calendar opens on the first day.",
        )}
      </p>
      <Feedback query={q} />
      {q.data && !rows.length && (
        <Empty
          description={l("Bu aralıkta vardiya yok", "No shifts in this range")}
        />
      )}
      <ul className="record-list">
        {rows.slice((page - 1) * 8, page * 8).map((s) => (
          <li key={s.id}>
            {teamId && (
              <ReturnLink to={"/workforce-users/" + s.workforceUserId}>
                {s.workforceUser.firstName} {s.workforceUser.lastName}
              </ReturnLink>
            )}
            <span>
              {time(s.startAt)} – {time(s.endAt)}
            </span>
            <strong>
              {l("Aralıktaki süre", "Time in range")} ·{" "}
              {duration(minutesInRange([s], from, to))}
            </strong>
            {s.note && <span>{s.note}</span>}
          </li>
        ))}
      </ul>
      <Pagination
        simple
        hideOnSinglePage
        current={page}
        pageSize={8}
        total={rows.length}
        onChange={(p) => set({ ...range, page: p })}
      />
    </>
  );
}
type Hours = {
  total: number;
  night: number;
  holiday: number;
  weekend: number;
  overtime: number;
};
type Sheet = { totals: Hours; days: (Hours & { date: string })[] };
export function Timesheet({ id }: { id: number }) {
  const l = useLabels();
  const [month, set] = useState(() => {
    const m = today().format("YYYY-MM");
    return m < "2026-01" ? "2026-01" : m > "2027-12" ? "2027-12" : m;
  });
  const q = useQuery({
    queryKey: ["shifts", "timesheet", id, month],
    queryFn: async ({ signal }) =>
      (
        await http.get<Sheet>("/workforce-users/" + id + "/timesheet", {
          params: { month },
          signal,
        })
      ).data,
  });
  const hours = (value: number) =>
    value.toLocaleString(l("tr-TR", "en-US"), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + l(" sa.", " h");
  const fields: [keyof Hours, string][] = [
    ["total", l("Toplam", "Total")],
    ["overtime", l("Fazla çalışma", "Overtime")],
    ["night", l("Gece", "Night")],
    ["weekend", l("Hafta sonu", "Weekend")],
    ["holiday", l("Resmî tatil", "Public holiday")],
  ];
  return (
    <>
      <div className="record-tools">
        <DatePicker
          aria-label={l("Puantaj ayı", "Timesheet month")}
          picker="month"
          allowClear={false}
          minDate={dayjs("2026-01-01")}
          maxDate={dayjs("2027-12-31")}
          value={dayjs(month + "-01")}
          onChange={(v) => v && set(v.format("YYYY-MM"))}
        />
      </div>
      <p className="record-note">
        {l(
          "Planlanan vardiyalara göre hesaplanır (ondalık saat). Süre türleri örtüşebilir.",
          "Based on scheduled shifts (decimal hours). Categories may overlap.",
        )}
      </p>
      <Feedback query={q} />
      {q.data && (
        <>
          <Metrics
            items={fields.map(([k, label]) => [
              label,
              hours(q.data!.totals[k]),
            ])}
          />
          <h3>{l("Günlük döküm", "Daily breakdown")}</h3>
          {!q.data.days.length && <Empty />}
          <ul className="record-list">
            {q.data.days.map((d) => (
              <li key={d.date}>
                <strong>
                  {dayjs(d.date).format("DD.MM.YYYY")} · {hours(d.total)}
                </strong>
                {fields
                  .slice(1)
                  .filter(([k]) => d[k] > 0)
                  .map(([k, label]) => (
                    <span key={k}>
                      {label} · {hours(d[k])}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
