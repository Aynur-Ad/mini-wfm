import { Collapse } from "antd";
import { usePageState } from "../navigation/use-page-state";
import type { ReactNode } from "react";
import { CalendarOutlined } from "@ant-design/icons";
import { DashboardFailureAnalysis } from "../analytics/failure-analysis-section";
import { PageHeader } from "../components/page-header";
import { useLanguage, useTranslation } from "../i18n/language";

export function DashboardPage({
  now,
  summary,
  summaryCharts,
}: {
  now: number;
  summary?: ReactNode;
  summaryCharts?: ReactNode;
}) {
  const t = useTranslation(),
    language = useLanguage();
  const [analysis, setAnalysis] = usePageState("failure-analysis-open", false);
  return (
    <section className="dashboard-page">
      <PageHeader
        title={t("Genel bakış")}
        homePage
        actions={
          <time>
            <CalendarOutlined aria-hidden />
            {new Intl.DateTimeFormat(language, {
              dateStyle: "long",
              timeZone: "Europe/Istanbul",
            }).format(new Date(now))}
          </time>
        }
      />
      {summary}
      {summaryCharts}
      <Collapse
        className="home-analysis"
        activeKey={analysis ? ["analysis"] : []}
        onChange={(keys) => setAnalysis(keys.includes("analysis"))}
        items={[
          {
            key: "analysis",
            label: t("Arıza ve Kök Neden Analizi"),
            children: <DashboardFailureAnalysis />,
          },
        ]}
      />
    </section>
  );
}
