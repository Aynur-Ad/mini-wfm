import { useSearchParams } from "react-router-dom";
import { validDay } from "../utils/dashboard-filters";
import { PageHeader } from "../components/page-header";
import { usePageState } from "../navigation/use-page-state";
import type { Dayjs } from "dayjs";
import { useState } from "react";
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Select,
  Space,
  Spin,
  message,
} from "antd";
import {
  CalendarOutlined,
  ClearOutlined,
  LeftOutlined,
  RightOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getOrderTeams } from "../work-orders/work-orders.api";
import { allPeople, monday, useShiftsRange } from "../api/shifts";
import { useSession } from "../auth/use-session";
import { useLanguage, useTranslation } from "../i18n/language";
import { ShiftPlanner } from "../components/shift-planner";

import { ShiftWeekBoard } from "../components/shift-week-board";

export function ShiftsPage() {
  const t = useTranslation(),
    lang = useLanguage(),
    client = useQueryClient(),
    { account } = useSession();
  const [searchParams] = useSearchParams();
  const requestedDay = searchParams.get("date");
  const homeDay = validDay(requestedDay) ? requestedDay : undefined;
  function selection(key: string) {
    const id = Number(searchParams.get(key));
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
  }
  const [calendar, setCalendar] = usePageState<{
    period: "day" | "week" | "month";
    week: Dayjs;
    team?: number;
    person?: number;
    view: "week" | "agenda";
  }>("calendar", {
    team: selection("teamId"),
    person: selection("workforceUserId"),
    period: homeDay ? "day" : "week",
    week: homeDay ? dayjs(homeDay) : monday(),
    view: window.matchMedia("(max-width: 680px)").matches ? "agenda" : "week",
  });
  const { period, week, team, person, view } = calendar;
  const setPeriod = (period: "day" | "week" | "month") =>
    setCalendar((old) => ({ ...old, period }));
  const setWeek = (week: Dayjs) => setCalendar((old) => ({ ...old, week }));
  const setTeam = (team: number | undefined) =>
    setCalendar((old) => ({ ...old, team, person: undefined }));
  const setPerson = (person: number | undefined) =>
    setCalendar((old) => ({ ...old, person }));
  const setView = (view: "week" | "agenda") =>
    setCalendar((old) => ({ ...old, view }));
  const [form, setForm] = useState<"person" | "rotation">();
  const [feedback, feedbackHolder] = message.useMessage();
  const start =
    period === "day"
      ? week.startOf("day")
      : period === "month"
        ? week.startOf("month")
        : monday(week);
  const end = start.add(1, period);
  const shifts = useShiftsRange(start, end, team);
  const chooseRange = (range: "today" | "week" | "next" | "month") => {
    setPeriod(range === "today" ? "day" : range === "month" ? "month" : "week");
    setWeek(range === "next" ? monday().add(7, "day") : dayjs());
  };
  const quickRanges = [
    {
      key: "today",
      label: t("Bugün"),
      active: period === "day" && start.isSame(dayjs(), "day"),
    },
    {
      key: "week",
      label: t("Bu hafta"),
      active: period === "week" && start.isSame(monday(), "day"),
    },
    {
      key: "next",
      label: t("Gelecek hafta"),
      active: period === "week" && start.isSame(monday().add(7, "day"), "day"),
    },
    {
      key: "month",
      label: t("Bu ay"),
      active: period === "month" && start.isSame(dayjs(), "month"),
    },
  ] as const;
  const teams = useQuery({
    queryKey: ["teams", "order-options"],
    queryFn: getOrderTeams,
  });
  const people = useQuery({
    queryKey: ["workforce-users", "calendar-options"],
    queryFn: allPeople,
  });
  const write =
    account.data?.role === "ADMIN" || account.data?.role === "PLANNER";
  const days = Array.from({ length: end.diff(start, "day") }, (_, i) =>
    start.add(i, "day").locale(lang),
  );
  const visible = (people.data ?? [])
    .filter(
      (p) =>
        (!team || p.teamId === team) &&
        (!person || p.id === person) &&
        (p.isActive || shifts.data?.some((s) => s.workforceUserId === p.id)),
    )
    .sort(
      (a, b) =>
        (a.team?.name ?? "").localeCompare(b.team?.name ?? "", lang) ||
        a.firstName.localeCompare(b.firstName, lang),
    );
  const canOpen = !!people.data && !!teams.data;
  return (
    <section>
      {feedbackHolder}
      <PageHeader
        title={t("Vardiya takvimi")}
        actions={
          write && (
            <Space wrap>
              <Button
                disabled={!canOpen}
                icon={<CalendarOutlined />}
                onClick={() => setForm("rotation")}
              >
                {t("Otomatik vardiya planı")}
              </Button>
              <Button
                disabled={!canOpen}
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setForm("person")}
              >
                {t("Vardiya ata")}
              </Button>
            </Space>
          )
        }
      />
      <Card className="calendar-card">
        <div className="calendar-tools">
          <Space wrap>
            <Button
              aria-label={t("Önceki dönem")}
              icon={<LeftOutlined />}
              onClick={() => setWeek(start.subtract(1, period))}
            />
            <DatePicker
              className="calendar-date-picker"
              aria-label={t("Tarih seç")}
              allowClear={false}
              value={week}
              format="DD MMM YYYY"
              onChange={(date) => {
                if (date) setWeek(date);
              }}
            />
            <span className="calendar-range-label">
              {start.locale(lang).format("D MMM")} –{" "}
              {end.subtract(1, "day").locale(lang).format("D MMM YYYY")}
            </span>
            <Button
              aria-label={t("Sonraki dönem")}
              icon={<RightOutlined />}
              onClick={() => setWeek(start.add(1, period))}
            />
          </Space>
          <Space wrap>
            <Select
              allowClear
              aria-label={t("Ekip")}
              placeholder={t("Tüm ekipler")}
              value={team}
              options={teams.data?.map((x) => ({ value: x.id, label: x.name }))}
              onChange={(v) => {
                setTeam(v);
                setPerson(undefined);
              }}
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              aria-label={t("Personel")}
              placeholder={t("Tüm personel")}
              value={person}
              options={people.data
                ?.filter((p) => !team || p.teamId === team)
                .map((p) => ({
                  value: p.id,
                  label: p.firstName + " " + p.lastName,
                }))}
              onChange={setPerson}
            />
            <Button
              icon={<ClearOutlined aria-hidden />}
              onClick={() =>
                setCalendar((old) => ({
                  ...old,
                  team: undefined,
                  person: undefined,
                  period: "week",
                  week: monday(),
                }))
              }
            >
              {t("Filtreleri temizle")}
            </Button>
          </Space>
        </div>
        <div
          className="calendar-quick-ranges"
          role="group"
          aria-label={t("Hızlı tarih aralığı")}
        >
          {quickRanges.map((range) => (
            <Button
              key={range.key}
              type={range.active ? "primary" : "default"}
              aria-pressed={range.active}
              onClick={() => chooseRange(range.key)}
            >
              {range.label}
            </Button>
          ))}
        </div>
        {shifts.isError || people.isError || teams.isError ? (
          <Alert
            type="error"
            showIcon
            title={t("Bazı veriler yüklenemedi")}
            action={
              <Button
                onClick={() => {
                  void shifts.refetch();
                  void people.refetch();
                  void teams.refetch();
                }}
              >
                {t("Tekrar dene")}
              </Button>
            }
          />
        ) : shifts.isPending || people.isPending ? (
          <Spin />
        ) : (
          <ShiftWeekBoard
            period={period}
            view={view}
            setView={setView}
            days={days}
            people={visible}
            shifts={shifts.data ?? []}
          />
        )}
      </Card>
      {form && (
        <ShiftPlanner
          mode={form}
          date={(start.isAfter(dayjs()) ? start : dayjs().add(1, "day")).format(
            "YYYY-MM-DD",
          )}
          people={people.data ?? []}
          teams={teams.data ?? []}
          initialTeam={teams.data?.find((x) => x.id === team && x.isActive)?.id}
          close={() => setForm(undefined)}
          saved={(date, newTeam) => {
            setForm(undefined);
            setWeek(dayjs(date));
            setTeam(newTeam);
            setPerson(undefined);
            void client.invalidateQueries({ queryKey: ["shifts"] });
            void client.invalidateQueries({
              queryKey: ["workforce-users", "list", "page"],
            });
            void feedback.success(t("Vardiyalar kaydedildi"));
          }}
        />
      )}
    </section>
  );
}
