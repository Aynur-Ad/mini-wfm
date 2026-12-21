import { lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Skeleton } from "antd";
import {
  ArrowUpOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  UserAddOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  ScheduleOutlined,
  TeamOutlined,
  CalendarOutlined,
} from "@ant-design/icons";
import { DashboardPage } from "../dashboard-page";
import { ReturnLink } from "../../components/return-link";
import { getDashboardSummary } from "../../api/dashboard";
import { useVisibleClock } from "../../hooks/use-visible-polling";
import { useLanguage, useTranslation } from "../../i18n/language";
import { homeDay } from "./home-utils";
import "./home.css";
const Charts = lazy(() =>
  import("./dashboard-charts").then((module) => ({
    default: module.DashboardCharts,
  })),
);
const openOrders =
  "/work-orders?status=OPEN&status=ASSIGNED&status=IN_PROGRESS";
export function HomePage() {
  const t = useTranslation(),
    language = useLanguage(),
    { active, now } = useVisibleClock(true);
  const query = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: ({ signal }) => getDashboardSummary(signal),
    enabled: active,
    refetchInterval: active ? 300000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const data = query.data,
    day = data ? homeDay(data.generatedAt) : undefined;
  const cards = data
    ? [
        {
          label: t("Açık iş emri"),
          value: data.openWorkOrders,
          to: openOrders,
          icon: <ScheduleOutlined />,
        },
        {
          label: t("Geciken"),
          value: data.overdueWorkOrders,
          to: "/work-orders?overdue=true",
          icon: <ClockCircleOutlined />,
          tone: "late",
        },
        {
          label: t("Acil açık işler"),
          value: data.urgentOpenWorkOrders,
          to: openOrders + "&priority=URGENT",
          icon: <ThunderboltOutlined />,
          tone: "urgent",
        },
        {
          label: t("Atanmamış işler"),
          value: data.unassignedOpenWorkOrders,
          to: openOrders + "&teamId=none",
          icon: <UserAddOutlined />,
        },
        {
          label: t("Bugün tamamlanan"),
          value: data.completedToday,
          to: `/work-orders?status=COMPLETED&completedOn=${day}`,
          icon: <CheckCircleOutlined />,
          tone: "done",
        },
        {
          label: t("Bugün vardiyada"),
          value: `${data.staffOnShiftToday.count} / ${data.staffOnShiftToday.totalActive}`,
          to: `/shifts?date=${day}`,
          icon: <TeamOutlined />,
        },
        {
          label: t("Bekleyen izin"),
          value: data.pendingLeaves,
          to: "/leaves?status=PENDING",
          icon: <CalendarOutlined />,
        },
        {
          label: t("Bugün izinli"),
          value: data.onLeaveToday,
          to: `/leaves?onDate=${day}`,
          icon: <CalendarOutlined />,
        },
      ]
    : [];
  return (
    <DashboardPage
      now={now}
      summary={
        <>
          {data && (
            <div className="home-last-update">
              <time dateTime={data.generatedAt}>
                {t("Son güncelleme: {time} ({minutes} dk önce)", {
                  time: new Intl.DateTimeFormat(language, {
                    timeZone: "Europe/Istanbul",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  }).format(new Date(data.generatedAt)),
                  minutes: Math.max(
                    0,
                    Math.floor((now - Date.parse(data.generatedAt)) / 60000),
                  ),
                })}
              </time>
              <Button
                size="small"
                icon={<ReloadOutlined aria-hidden />}
                loading={query.isFetching}
                onClick={() => void query.refetch()}
              >
                {t("Yenile")}
              </Button>
            </div>
          )}
          {data && day && day !== homeDay(new Date(now).toISOString()) && (
            <Alert
              type="warning"
              showIcon
              title={t(
                "Özet {day} tarihine ait. Günlük kartlar bu tarihi gösteriyor.",
                {
                  day: new Intl.DateTimeFormat(language, {
                    dateStyle: "long",
                    timeZone: "Europe/Istanbul",
                  }).format(new Date(data.generatedAt)),
                },
              )}
            />
          )}
          {query.isError && (
            <Alert
              type="error"
              showIcon
              title={t("Ana sayfa özeti yüklenemedi")}
              action={
                !data ? (
                  <Button onClick={() => void query.refetch()}>
                    {t("Yenile")}
                  </Button>
                ) : undefined
              }
              description={
                data ? t("Son alınan özet gösteriliyor.") : undefined
              }
            />
          )}
          {query.isPending ? (
            <div
              className="metric-grid home-summary-grid"
              role="status"
              aria-label={t("Ana sayfa özeti yükleniyor")}
            >
              {Array.from({ length: 8 }, (_, i) => (
                <div className="metric home-summary-card" key={i}>
                  <Skeleton active paragraph={{ rows: 1 }} />
                </div>
              ))}
            </div>
          ) : (
            data && (
              <>
                <div className="metric-grid home-summary-grid">
                  {cards.map((card) => (
                    <ReturnLink
                      className={`metric home-summary-card${card.tone ? " is-" + card.tone : ""}`}
                      key={card.label}
                      to={card.to}
                    >
                      <span className="metric-icon">{card.icon}</span>
                      <span>{card.label}</span>
                      <strong>{card.value}</strong>
                      <ArrowUpOutlined className="metric-arrow" aria-hidden />
                    </ReturnLink>
                  ))}
                </div>
              </>
            )
          )}
        </>
      }
      summaryCharts={
        data ? (
          <Suspense fallback={<Skeleton active />}>
            <Charts summary={data} />
          </Suspense>
        ) : undefined
      }
    />
  );
}
