import type { ReactNode } from "react";
import { CalendarOutlined } from "@ant-design/icons";
import { DashboardFailureAnalysis } from "../analytics/failure-analysis-section";
import { PageHeader } from "../components/page-header";
import { useLanguage, useTranslation } from "../i18n/language";

export function DashboardPage({
  summary,
  summaryCharts,
}: {
  summary?: ReactNode;
  summaryCharts?: ReactNode;
}) {
  const t = useTranslation(),
    language = useLanguage();
  return (
    <section className="dashboard-page">
      <PageHeader
        title={t("Genel bakış")}
        homePage
        actions={
          <time>
            <CalendarOutlined aria-hidden />
            {new Intl.DateTimeFormat(language, { dateStyle: "long" }).format(
              new Date(),
            )}
          </time>
        }
      />
      {summary}
      {summaryCharts}
      <DashboardFailureAnalysis />
    </section>
  );
}
