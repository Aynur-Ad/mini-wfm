import { brand } from "../brand";
import { CompactTable } from "../responsive/compact-table";
import { FailureAnalysisSection } from "../analytics/failure-analysis-section";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Tabs,
  Button,
  Card,
  DatePicker,
  Empty,
  Select,
  Space,
  Spin,
  Tag,
} from "antd";
import type { TableColumnsType } from "antd";
import {
  BarChartOutlined,
  DownloadOutlined,
  PrinterOutlined,
  TeamOutlined,
  ClockCircleOutlined,
  ScheduleOutlined,
  ReloadOutlined,
  ClearOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { getTeamSummary } from "../api/operations";
import type { TeamSummary } from "../api/operations";
import { monday } from "../api/shifts";
import { useTranslation, useLanguage } from "../i18n/language";
import { usePageState } from "../navigation/use-page-state";
import {
  downloadCsv,
  summarizeTeams,
  validReportRange,
} from "../utils/reporting";
import { statusLabels } from "../work-orders/work-orders";
import type { Status } from "../work-orders/work-orders";
import "./operations.css";
function TeamReportContent() {
  const t = useTranslation(),
    language = useLanguage();
  const [filters, setFilters] = usePageState<{
    from: string;
    to: string;
    team?: number;
  }>("reports", {
    from: monday().toISOString(),
    to: monday().add(7, "day").toISOString(),
  });
  const valid = validReportRange(filters.from, filters.to);
  const report = useQuery({
    queryKey: ["reports", "team-summary", filters.from, filters.to],
    enabled: valid,
    queryFn: ({ signal }) => getTeamSummary(filters.from, filters.to, signal),
  });
  const rows =
      report.data?.filter(
        (row) => filters.team === undefined || row.teamId === filters.team,
      ) ?? [],
    totals = summarizeTeams(rows);
  const format = (n: number) =>
    new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(n);
  const maxHours = Math.max(1, ...rows.map((row) => row.totalShiftHours));
  const columns: TableColumnsType<TeamSummary> = [
    {
      title: t("Ekip"),
      key: "team",
      dataIndex: "teamName",
      render: (name: string, row) => (
        <ReturnLink className="report-team-name" to={`/teams/${row.teamId}`}>
          {name}
        </ReturnLink>
      ),
      sorter: (a, b) => a.teamName.localeCompare(b.teamName, language),
    },
    {
      title: t("Aktif üye"),
      dataIndex: "activeMemberCount",
      align: "right",
      sorter: (a, b) => a.activeMemberCount - b.activeMemberCount,
    },
    {
      title: t("Devam ediyor"),
      align: "right",
      render: (_, row) => row.workOrderCounts.IN_PROGRESS,
    },
    {
      title: t("Tamamlandı"),
      align: "right",
      render: (_, row) => (
        <Tag color="green">{row.workOrderCounts.COMPLETED}</Tag>
      ),
    },
    {
      title: t("Gecikti"),
      dataIndex: "overdueWorkOrderCount",
      align: "right",
      render: (n: number) => <Tag color={n ? "orange" : "default"}>{n}</Tag>,
    },
    {
      title: t("Vardiya saati"),
      dataIndex: "totalShiftHours",
      align: "right",
      render: format,
      sorter: (a, b) => a.totalShiftHours - b.totalShiftHours,
    },
  ];
  function quick(kind: "today" | "week" | "month") {
    const from =
      kind === "today"
        ? dayjs().startOf("day")
        : kind === "week"
          ? monday()
          : dayjs().startOf("month");
    const to = from.add(
      1,
      kind === "today" ? "day" : kind === "week" ? "week" : "month",
    );
    setFilters((old) => ({
      ...old,
      from: from.toISOString(),
      to: to.toISOString(),
    }));
  }
  function exportReport() {
    downloadCsv(
      `${brand.name}-Ekip-Raporu-${dayjs(filters.from).format("YYYY-MM-DD")}.csv`,
      [
        [
          t("Başlangıç tarihi"),
          t("Bitiş tarihi"),
          t("Ekip"),
          t("Aktif üye"),
          ...Object.values(statusLabels).map((label) => t(label)),
          t("Gecikti"),
          t("Vardiya saati"),
        ],
        ...rows.map((row) => [
          dayjs(filters.from).format("YYYY-MM-DD"),
          dayjs(filters.to).subtract(1, "day").format("YYYY-MM-DD"),
          row.teamName,
          row.activeMemberCount,
          ...(Object.keys(statusLabels) as Status[]).map(
            (status) => row.workOrderCounts[status],
          ),
          row.overdueWorkOrderCount,
          row.totalShiftHours,
        ]),
      ],
    );
  }
  return (
    <section className="operations-page reports-page">
      <div className="failure-report-actions">
        {" "}
        <Space wrap>
          <Button
            icon={<ReloadOutlined aria-hidden />}
            loading={report.isFetching}
            disabled={!valid}
            onClick={() => void report.refetch()}
          >
            {t("Yenile")}
          </Button>
          <Button
            icon={<PrinterOutlined aria-hidden />}
            disabled={!report.isSuccess || !rows.length}
            onClick={() => window.print()}
          >
            {t("Yazdır")}
          </Button>
          <Button
            type="primary"
            icon={<DownloadOutlined aria-hidden />}
            disabled={!valid || !report.isSuccess || !rows.length}
            onClick={exportReport}
          >
            {t("CSV indir")}
          </Button>
        </Space>
      </div>
      <div className="operations-intro">
        <span className="operations-emblem">
          <BarChartOutlined aria-hidden />
        </span>
        <div>
          <h2>{t("Ekip performans raporu")}</h2>
          <p>
            {t(
              "Vardiya sürelerini ve ekiplerin güncel iş yükünü tek ekranda değerlendirin.",
            )}
          </p>
        </div>
      </div>
      <Card className="operations-filters">
        <div className="report-filter-row">
          <div>
            <label htmlFor="report-date">{t("Vardiya tarih aralığı")}</label>
            <label className="access-label" htmlFor="report-date-end">
              {t("Bitiş tarihi")}
            </label>
            <DatePicker.RangePicker
              format={language === "tr" ? "DD.MM.YYYY" : "DD MMM YYYY"}
              id={{ start: "report-date", end: "report-date-end" }}
              allowClear={false}
              value={[
                dayjs(filters.from),
                dayjs(filters.to).subtract(1, "day"),
              ]}
              onChange={(range) => {
                if (range?.[0] && range[1])
                  setFilters((old) => ({
                    ...old,
                    from: range[0]!.startOf("day").toISOString(),
                    to: range[1]!.add(1, "day").startOf("day").toISOString(),
                  }));
              }}
            />
          </div>
          <div>
            <label htmlFor="report-team">{t("Ekip")}</label>
            <Select
              id="report-team"
              showSearch
              optionFilterProp="label"
              allowClear
              placeholder={t("Tüm ekipler")}
              value={filters.team}
              options={report.data?.map((row) => ({
                value: row.teamId,
                label: row.teamName,
              }))}
              onChange={(team) => setFilters((old) => ({ ...old, team }))}
            />
          </div>
          <Space className="report-quick" wrap>
            <Button
              icon={<ClearOutlined aria-hidden />}
              onClick={() =>
                setFilters({
                  from: monday().toISOString(),
                  to: monday().add(7, "day").toISOString(),
                })
              }
            >
              {t("Filtreleri temizle")}
            </Button>
            <Button onClick={() => quick("today")}>{t("Bugün")}</Button>
            <Button onClick={() => quick("week")}>{t("Bu hafta")}</Button>
            <Button onClick={() => quick("month")}>{t("Bu ay")}</Button>
          </Space>
        </div>
      </Card>
      {!valid && (
        <Alert
          showIcon
          type="warning"
          title={t("Rapor aralığı en fazla 31 gün olabilir.")}
        />
      )}
      <Alert
        className="report-scope"
        showIcon
        type="info"
        title={t("Rapor kapsamı")}
        description={t(
          "Tarih aralığı yalnızca vardiya saatlerine uygulanır. Üye ve iş emri sayıları güncel durumu gösterir; ekipsiz iş emirleri dahil değildir.",
        )}
      />
      {report.isError ? (
        <Alert
          showIcon
          type="error"
          title={t("Rapor yüklenemedi")}
          action={
            <Button onClick={() => void report.refetch()}>{t("Yenile")}</Button>
          }
        />
      ) : report.isPending && valid ? (
        <div className="operations-loading">
          <Spin size="large" />
        </div>
      ) : (
        valid && (
          <>
            <div className="report-metrics">
              {[
                {
                  label: t("Aktif üye"),
                  value: format(totals.members),
                  icon: <TeamOutlined aria-hidden />,
                  hint: t("Güncel ekip üyeleri"),
                },
                {
                  label: t("Vardiya saati"),
                  value: format(totals.hours),
                  icon: <ClockCircleOutlined aria-hidden />,
                  hint: t("Seçilen tarih aralığında"),
                },
                {
                  label: t("Ekiplere bağlı iş emirleri"),
                  value: format(totals.total),
                  icon: <ScheduleOutlined aria-hidden />,
                  hint: t("Güncel durum"),
                },
                {
                  label: t("Geciken iş emirleri"),
                  value: format(totals.overdue),
                  icon: <ClockCircleOutlined aria-hidden />,
                  hint: t("Henüz kapanmamış"),
                },
              ].map((metric) => (
                <Card key={metric.label}>
                  <span className="report-metric-icon">{metric.icon}</span>
                  <span>{metric.label}</span>
                  <strong>{metric.value}</strong>
                  <small>{metric.hint}</small>
                </Card>
              ))}
            </div>
            <div className="report-charts">
              <Card title={t("Ekiplere göre vardiya saatleri")}>
                <p className="report-chart-caption">
                  {dayjs(filters.from).format("DD.MM.YYYY")} —{" "}
                  {dayjs(filters.to).subtract(1, "day").format("DD.MM.YYYY")}
                </p>
                {rows.length ? (
                  <ul className="report-hour-bars">
                    {rows.map((row) => (
                      <li key={row.teamId}>
                        <div>
                          <span>{row.teamName}</span>
                          <strong>
                            {format(row.totalShiftHours)} {t("saat")}
                          </strong>
                        </div>
                        <div className="report-bar-track" aria-hidden>
                          <span
                            style={{
                              width: `${(100 * row.totalShiftHours) / maxHours}%`,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty description={t("Kayıt bulunamadı")} />
                )}
              </Card>
              <Card title={t("Güncel iş emri dağılımı")}>
                <div className="report-status-list">
                  {(Object.keys(statusLabels) as Status[]).map((status) => (
                    <div key={status}>
                      <div>
                        <span>
                          <i
                            className={
                              "status-dot status-" + status.toLowerCase()
                            }
                          />
                          {t(statusLabels[status])}
                        </span>
                        <strong>{totals.counts[status]}</strong>
                      </div>
                      <div className="report-bar-track" aria-hidden>
                        <span
                          className={"status-" + status.toLowerCase()}
                          style={{
                            width: `${totals.total ? (100 * totals.counts[status]) / totals.total : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
            <Card
              className="report-table"
              title={t("Ekip detayları")}
              extra={<span>{t("Toplam {n} kayıt", { n: rows.length })}</span>}
            >
              <CompactTable
                rowKey="teamId"
                dataSource={rows}
                columns={columns}
                pagination={{ pageSize: 10, hideOnSinglePage: true }}
                scroll={{ x: 760 }}
              />
              <table className="report-print-table">
                <thead>
                  <tr>
                    {[
                      t("Ekip"),
                      t("Aktif üye"),
                      t("Devam ediyor"),
                      t("Tamamlandı"),
                      t("Gecikti"),
                      t("Vardiya saati"),
                    ].map((label) => (
                      <th key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.teamId}>
                      <td>{row.teamName}</td>
                      <td>{row.activeMemberCount}</td>
                      <td>{row.workOrderCounts.IN_PROGRESS}</td>
                      <td>{row.workOrderCounts.COMPLETED}</td>
                      <td>{row.overdueWorkOrderCount}</td>
                      <td>{format(row.totalShiftHours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )
      )}
    </section>
  );
}

export function ReportsPage() {
  const t = useTranslation();
  const [tab, setTab] = usePageState<string>(
    "reports-tab",
    window.location.hash === "#failure-analysis" ? "failures" : "teams",
  );
  return (
    <section className="operations-page reports-page">
      <PageHeader title={t("Raporlar")} />
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: "teams",
            label: t("Ekip Performansı"),
            children: <TeamReportContent />,
          },
          {
            key: "failures",
            label: t("Arıza ve Kök Neden Analizi"),
            children: <FailureAnalysisSection />,
          },
        ]}
      />
    </section>
  );
}
