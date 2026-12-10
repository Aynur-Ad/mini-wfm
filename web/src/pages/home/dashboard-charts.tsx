import { Line, Bar } from "@ant-design/charts";
import { Card, Empty } from "antd";
import type { DashboardSummary } from "../../api/dashboard";
import { useLanguage, useTranslation } from "../../i18n/language";
import { useDarkMode } from "../../theme";
import { chartDay } from "./home-utils";
export function DashboardCharts({ summary }: { summary: DashboardSummary }) {
  const t = useTranslation(),
    language = useLanguage(),
    dark = useDarkMode();
  const tokens = getComputedStyle(document.documentElement);
  const accent = tokens.getPropertyValue("--accent").trim() || "#134e4a";
  const success = tokens.getPropertyValue("--success").trim() || "#24724f";
  const danger = tokens.getPropertyValue("--danger").trim() || "#a33243";
  const opened = t("Açılan"),
    completed = t("Tamamlanan"),
    open = t("Açık iş emri"),
    late = t("Geciken");
  const days = summary.last7Days.flatMap((day) => [
    { day: chartDay(day.date, language), type: opened, count: day.opened },
    {
      day: chartDay(day.date, language),
      type: completed,
      count: day.completed,
    },
  ]);
  const teams = summary.byTeam.flatMap((team) => [
    {
      team: `${team.teamName} (#${team.teamId})`,
      type: open,
      count: team.openWorkOrders,
    },
    {
      team: `${team.teamName} (#${team.teamId})`,
      type: late,
      count: team.overdueWorkOrders,
    },
  ]);
  const shared = {
    autoFit: true,
    animate: false,
    theme: dark ? "classicDark" : "classic",
    interaction: { legendFilter: false, elementSelect: false },
    legend: { color: { position: "top" as const } },
  };
  return (
    <div className="analysis-grid home-charts-grid">
      <Card title={t("Son 7 gün · İş emirleri")}>
        {days.some((row) => row.count > 0) ? (
          <Line
            {...shared}
            height={300}
            data={days}
            xField="day"
            yField="count"
            colorField="type"
            scale={{
              color: {
                domain: [opened, completed],
                range: [accent, success],
              },
              y: { domainMin: 0 },
            }}
          />
        ) : (
          <Empty description={t("Son 7 gün için iş emri kaydı bulunmuyor.")} />
        )}
      </Card>
      <Card title={t("Ekip bazında açık ve geciken iş emirleri")}>
        {teams.some((row) => row.count > 0) ? (
          <Bar
            {...shared}
            height={Math.max(300, summary.byTeam.length * 58)}
            data={teams}
            xField="team"
            yField="count"
            colorField="type"
            group
            scale={{
              color: { domain: [open, late], range: [accent, danger] },
              y: { domainMin: 0 },
            }}
          />
        ) : (
          <Empty description={t("Ekipler için açık iş emri bulunmuyor.")} />
        )}
      </Card>
    </div>
  );
}
