import { brand } from "../brand";
import { CompactTable } from "../responsive/compact-table";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
} from "antd";
import type { TableColumnsType } from "antd";
import {
  ClearOutlined,
  DownloadOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { http } from "../api/http";
import { useWorkspaceTeams } from "../hooks/use-workspace-records";
import { useLanguage, useTranslation } from "../i18n/language";
import { usePageState } from "../navigation/use-page-state";
import { downloadCsv } from "../utils/reporting";
import { monday } from "../api/shifts";
import { CountBars, FailureDonut } from "./failure-charts";
import {
  analysisColors,
  analysisTotals,
  distribution,
  identity,
  normalizeAnalysisCode,
  largestSlices,
} from "./failure-analysis";
import type { Distribution, FailureAnalysisRow } from "./failure-analysis";
import { useCodeLabel } from "./use-code-label";
import "./failure-analysis.css";
export interface FailureFilters {
  from?: string;
  to?: string;
  teamId?: number;
  reasonCode?: string;
}
function useAnalysis(filters: FailureFilters) {
  return useQuery({
    queryKey: ["reports", "failure-analysis", filters],
    queryFn: async ({ signal }) =>
      (
        await http.get<FailureAnalysisRow[]>("/reports/failure-analysis", {
          params: filters,
          signal,
        })
      ).data,
    staleTime: 60000,
  });
}
export function DashboardFailureAnalysis() {
  const t = useTranslation(),
    report = useAnalysis({}),
    label = useCodeLabel(report.data);
  const [selected, setSelected] = useState<Distribution | null>(null),
    [root, setRoot] = useState<Distribution | null>(null);
  if (report.isError)
    return (
      <Alert
        type="error"
        showIcon
        title={t("Arıza analizi yüklenemedi")}
        action={
          <Button onClick={() => void report.refetch()}>{t("Yenile")}</Button>
        }
      />
    );
  if (report.isPending)
    return (
      <Card className="failure-analysis">
        <Spin />
      </Card>
    );
  const rows = report.data ?? [],
    visible = selected
      ? rows.filter((row) =>
          (selected.memberKeys ?? [selected.key]).includes(
            identity(row.faultCodeVersion, row.reasonCode),
          ),
        )
      : rows;
  return (
    <section
      className="failure-analysis"
      aria-label={t("Arıza ve Kök Neden Analizi")}
    >
      <div className="section-topline">
        <div>
          <span className="section-kicker">{t("Operasyon analizi")}</span>
          <h2>{t("Arıza ve Kök Neden Analizi")}</h2>
        </div>
        <Button href="/reports#failure-analysis">{t("Detaylı analiz")}</Button>
      </div>
      <p className="failure-analysis-caption">
        {t(
          "Tüm iş emirleri · Bir neden seçerek kök neden dağılımını daraltın.",
        )}
      </p>
      <div className="failure-analysis-grid">
        <Card
          title={t("En Sık Karşılaşılan Arıza Nedenleri")}
          extra={
            selected && (
              <Button
                size="small"
                onClick={() => {
                  setSelected(null);
                  setRoot(null);
                }}
              >
                {t("Seçimi temizle")}
              </Button>
            )
          }
        >
          <CountBars
            items={largestSlices(distribution(rows, "reasonCode"))}
            label={(item) => label("reasonCode", item.code, item.version)}
            selected={selected?.key}
            onSelect={(item) => {
              setSelected(selected?.key === item.key ? null : item);
              setRoot(null);
            }}
          />
        </Card>
        <Card
          title={t("Kök Neden Dağılımı")}
          extra={
            root && (
              <Button
                size="small"
                icon={<ClearOutlined aria-hidden />}
                onClick={() => setRoot(null)}
              >
                {t("Seçimi temizle")}
              </Button>
            )
          }
        >
          <FailureDonut
            items={distribution(visible, "rootCauseCode")}
            label={(item) => label("rootCauseCode", item.code, item.version)}
            selected={root?.key}
            onSelect={(item) => setRoot(root?.key === item.key ? null : item)}
          />
          {root && (
            <p className="failure-analysis-caption">
              {root.key === "other"
                ? t("Diğer")
                : label("rootCauseCode", root.code, root.version)}{" "}
              · {root.count} {t("İş Emri")}
            </p>
          )}
        </Card>
      </div>
    </section>
  );
}
export function FailureAnalysisSection() {
  const t = useTranslation(),
    language = useLanguage(),
    teams = useWorkspaceTeams();
  const [filters, setFilters] = usePageState<FailureFilters>(
    "failure-analysis",
    {
      from: dayjs().startOf("month").toISOString(),
      to: dayjs().add(1, "month").startOf("month").toISOString(),
    },
  );
  const report = useAnalysis(filters),
    all = useAnalysis({}),
    label = useCodeLabel([...(report.data ?? []), ...(all.data ?? [])]);
  const [focus, setFocus] = useState<{
    field: "rootCauseCode" | "resolutionCode";
    key: string;
    reasonKey?: string;
    keys?: string[];
  } | null>(null);
  const [page, setPage] = useState(1);
  const rows = (report.data ?? []).filter(
      (row) =>
        !focus ||
        ((focus.keys ?? [focus.key]).includes(
          identity(row.faultCodeVersion, row[focus.field]),
        ) &&
          (!focus.reasonKey ||
            identity(row.faultCodeVersion, row.reasonCode) ===
              focus.reasonKey)),
    ),
    totals = analysisTotals(rows);
  // Sol grafik seçimi geri alabilmek için sabit kalır; sağ grafik, tablo ve özetler birlikte daralır.
  const chartRows = report.data ?? [];
  const reasons = distribution(chartRows, "reasonCode"),
    roots = distribution(chartRows, "rootCauseCode"),
    solutions = distribution(rows, "resolutionCode");
  const topRoots = roots.slice(0, 5),
    maxMinutes = Math.max(1, ...solutions.map((x) => x.averageMinutes ?? 0));
  const number = (value: number | null) =>
    value === null
      ? "—"
      : value.toLocaleString(language, { maximumFractionDigits: 1 });
  const clearFocus = () => {
    setFocus(null);
    setPage(1);
  };
  const toggleFocus = (next: NonNullable<typeof focus>) => {
    setFocus((old) =>
      old?.field === next.field &&
      old.key === next.key &&
      old.reasonKey === next.reasonKey
        ? null
        : next,
    );
    setPage(1);
  };
  const resetFilters = () => {
    clearFocus();
    setFilters({
      from: dayjs().startOf("month").toISOString(),
      to: dayjs().add(1, "month").startOf("month").toISOString(),
    });
  };
  const change = (patch: Partial<FailureFilters>) => {
    clearFocus();
    setFilters((old) => ({ ...old, ...patch }));
  };
  const quick = (kind: "week" | "month" | "quarter") => {
    const from =
      kind === "week"
        ? monday()
        : kind === "month"
          ? dayjs().startOf("month")
          : dayjs().subtract(2, "month").startOf("month");
    const to =
      kind === "week"
        ? from.add(7, "day")
        : dayjs().add(1, "month").startOf("month");
    change({ from: from.toISOString(), to: to.toISOString() });
  };
  const columns: TableColumnsType<FailureAnalysisRow> = [
    ...(
      ["reasonCode", "causeCode", "rootCauseCode", "resolutionCode"] as const
    ).map((field, index) => ({
      key: field,
      title: t(
        ["Neden Kodu", "Sebep Kodu", "Kök Neden Kodu", "Çözüm Kodu"][
          index
        ] as "Neden Kodu",
      ),
      width: 230,
      render: (_: unknown, row: FailureAnalysisRow) => (
        <span>{label(field, row[field], row.faultCodeVersion)}</span>
      ),
    })),
    {
      title: t("İş Emri Sayısı"),
      dataIndex: "count",
      width: 130,
      align: "right",
      sorter: (a, b) => a.count - b.count,
    },
    {
      title: t("Ortalama Süre"),
      width: 160,
      align: "right",
      render: (_, row) => (
        <Tooltip title={`${t("Süre ölçülen iş emri")}: ${row.timedCount}`}>
          <span>
            {number(row.averageMinutes)}{" "}
            {row.averageMinutes !== null && t("dk")}
          </span>
        </Tooltip>
      ),
    },
  ];
  function exportRows() {
    downloadCsv(`${brand.name}-Ariza-Kok-Neden-Analizi.csv`, [
      [
        t("Başlangıç tarihi"),
        t("Bitiş tarihi"),
        t("Katalog sürümü"),
        t("Neden Kodu"),
        t("Sebep Kodu"),
        t("Kök Neden Kodu"),
        t("Çözüm Kodu"),
        t("İş Emri Sayısı"),
        t("Ortalama Süre") + " (" + t("dk") + ")",
        t("Süre ölçülen iş emri"),
      ],
      ...rows.map((row) => [
        filters.from ?? "",
        filters.to ?? "",
        row.faultCodeVersion,
        ...(
          [
            "reasonCode",
            "causeCode",
            "rootCauseCode",
            "resolutionCode",
          ] as const
        ).map((field) => label(field, row[field], row.faultCodeVersion)),
        row.count,
        row.averageMinutes === null
          ? ""
          : String(row.averageMinutes).replace(
              ".",
              language === "tr" ? "," : ".",
            ),
        row.timedCount,
      ]),
    ]);
  }
  const reasonOptions = [
    ...new Set(
      (all.data ?? [])
        .map((row) => normalizeAnalysisCode(row.reasonCode))
        .filter((code): code is string => !!code),
    ),
  ]
    .sort()
    .map((code) => ({ value: code, label: code }));
  return (
    <section
      id="failure-analysis"
      className="failure-analysis"
      aria-labelledby="failure-analysis-title"
    >
      <div className="section-topline">
        <div>
          <span className="section-kicker">
            {t("Elektrik dağıtım operasyonları")}
          </span>
          <h2 id="failure-analysis-title">{t("Arıza ve Kök Neden Analizi")}</h2>
        </div>
        <Space wrap>
          <Button icon={<ClearOutlined aria-hidden />} onClick={resetFilters}>
            {t("Filtreleri temizle")}
          </Button>
          <Button
            icon={<ReloadOutlined aria-hidden />}
            loading={report.isFetching}
            onClick={() => void report.refetch()}
          >
            {t("Yenile")}
          </Button>
          <Button
            type="primary"
            icon={<DownloadOutlined aria-hidden />}
            disabled={!report.isSuccess || !rows.length}
            onClick={exportRows}
          >
            {t("CSV indir")}
          </Button>
        </Space>
      </div>
      <p className="failure-analysis-caption">
        {t(
          "Tarih filtresi iş emrinin oluşturulma tarihine uygulanır. Süre, ilk çalışma başlangıcı ile tamamlanma arasındadır; eksik geçmişler ortalamaya dahil edilmez.",
        )}
      </p>
      <Card>
        <div className="failure-filter-bar">
          <div>
            <label htmlFor="failure-from">{t("İş emri tarih aralığı")}</label>
            <label className="access-label" htmlFor="failure-to">
              {t("Bitiş tarihi")}
            </label>
            <DatePicker.RangePicker
              id={{ start: "failure-from", end: "failure-to" }}
              allowClear={false}
              value={[
                dayjs(filters.from),
                dayjs(filters.to).subtract(1, "day"),
              ]}
              format="DD.MM.YYYY"
              disabledDate={(date) => date.isAfter(dayjs().endOf("day"))}
              onChange={(range) => {
                if (range?.[0] && range[1])
                  change({
                    from: range[0].startOf("day").toISOString(),
                    to: range[1].add(1, "day").startOf("day").toISOString(),
                  });
              }}
            />
          </div>
          <div>
            <label htmlFor="failure-team">{t("Ekip")}</label>
            <Select
              id="failure-team"
              classNames={{ popup: { root: "failure-filter-options" } }}
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={t("Tüm ekipler")}
              value={filters.teamId}
              loading={teams.isFetching}
              options={teams.data?.map((team) => ({
                value: team.id,
                label: team.name,
              }))}
              onChange={(teamId) => change({ teamId })}
            />
          </div>
          <div>
            <label htmlFor="failure-reason">{t("Neden Kodu")}</label>
            <Select
              id="failure-reason"
              classNames={{ popup: { root: "failure-filter-options" } }}
              allowClear
              showSearch
              placeholder={t("Tümü")}
              value={filters.reasonCode}
              options={reasonOptions}
              onChange={(reasonCode) => change({ reasonCode })}
            />
          </div>
          <Space wrap>
            <Button onClick={() => quick("week")}>{t("Bu hafta")}</Button>
            <Button onClick={() => quick("month")}>{t("Bu ay")}</Button>
            <Button onClick={() => quick("quarter")}>{t("Son 3 Ay")}</Button>
          </Space>
        </div>
      </Card>
      {focus && (
        <Tag closable onClose={clearFocus} style={{ marginTop: 16 }}>
          {t("Grafik seçimi aktif")}
        </Tag>
      )}
      {report.isError ? (
        <Alert
          style={{ marginTop: 20 }}
          type="error"
          showIcon
          title={t("Arıza analizi yüklenemedi")}
          action={
            <Button onClick={() => void report.refetch()}>{t("Yenile")}</Button>
          }
        />
      ) : report.isPending ? (
        <Card>
          <Spin />
        </Card>
      ) : (
        <>
          <div className="failure-analysis-metrics">
            {[
              [t("İş Emri Sayısı"), totals.count, t("Seçilen filtrelerde")],
              [t("Tamamlandı"), totals.completed, t("Kapanmış iş emirleri")],
              [
                t("Ortalama Süre"),
                number(totals.averageMinutes) + " " + t("dk"),
                t("Çalışma başlangıcından tamamlanmaya"),
              ],
              [
                t("Süre ölçülen iş emri"),
                totals.timedCount,
                t("Geçerli durum geçmişi"),
              ],
            ].map(([title, value, hint]) => (
              <Card key={title}>
                <span>{title}</span>
                <strong>{value}</strong>
                <small>{hint}</small>
              </Card>
            ))}
          </div>
          <div className="failure-analysis-grid">
            <Card
              title={t("Neden → Kök Neden Kırılımı")}
              extra={
                focus?.field === "rootCauseCode" && (
                  <Button
                    size="small"
                    icon={<ClearOutlined aria-hidden />}
                    onClick={clearFocus}
                  >
                    {t("Seçimi temizle")}
                  </Button>
                )
              }
            >
              <p className="failure-analysis-caption">
                {t("Bir grafik bölümünü seçerek tabloyu daraltın.")}
              </p>
              {!chartRows.length ? (
                <Empty description={t("Analiz için kayıt bulunamadı")} />
              ) : (
                reasons.map((reason) => {
                  const group = chartRows.filter(
                      (row) =>
                        identity(row.faultCodeVersion, row.reasonCode) ===
                        reason.key,
                    ),
                    segments: {
                      key: string;
                      label: string;
                      count: number;
                      keys?: string[];
                    }[] = [
                      ...topRoots.map((root) => ({
                        key: root.key,
                        label: label("rootCauseCode", root.code, root.version),
                        count: group
                          .filter(
                            (row) =>
                              identity(
                                row.faultCodeVersion,
                                row.rootCauseCode,
                              ) === root.key,
                          )
                          .reduce((s, row) => s + row.count, 0),
                      })),
                    ];
                  const other =
                    reason.count - segments.reduce((s, x) => s + x.count, 0);
                  if (other)
                    segments.push({
                      key: "other",
                      label: t("Diğer"),
                      count: other,
                      keys: [
                        ...new Set(
                          group
                            .map((row) =>
                              identity(row.faultCodeVersion, row.rootCauseCode),
                            )
                            .filter(
                              (key) =>
                                !topRoots.some((root) => root.key === key),
                            ),
                        ),
                      ],
                    });
                  return (
                    <div key={reason.key} className="failure-stack-row">
                      <div className="failure-stack-heading">
                        <span
                          title={label(
                            "reasonCode",
                            reason.code,
                            reason.version,
                          )}
                        >
                          {label("reasonCode", reason.code, reason.version)}
                        </span>
                        <strong>{reason.count}</strong>
                      </div>
                      <div className="failure-stack-track">
                        {segments.map(
                          (segment, index) =>
                            segment.count > 0 && (
                              <Tooltip
                                key={segment.key}
                                title={`${segment.label} · ${segment.count}`}
                              >
                                <button
                                  type="button"
                                  aria-label={`${label("reasonCode", reason.code, reason.version)} → ${segment.label}: ${segment.count}`}
                                  aria-pressed={
                                    focus?.field === "rootCauseCode" &&
                                    focus.key === segment.key &&
                                    focus.reasonKey === reason.key
                                  }
                                  onClick={() =>
                                    toggleFocus({
                                      field: "rootCauseCode",
                                      key: segment.key,
                                      reasonKey: reason.key,
                                      keys: segment.keys,
                                    })
                                  }
                                  style={{
                                    width: `${(100 * segment.count) / reason.count}%`,
                                    background:
                                      analysisColors[
                                        index % analysisColors.length
                                      ],
                                  }}
                                >
                                  {(100 * segment.count) / reason.count > 10
                                    ? segment.count
                                    : ""}
                                </button>
                              </Tooltip>
                            ),
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div className="failure-stack-legend">
                {topRoots.map((root, index) => (
                  <span
                    key={root.key}
                    title={label("rootCauseCode", root.code, root.version)}
                  >
                    <i
                      style={{
                        background:
                          analysisColors[index % analysisColors.length],
                      }}
                    />
                    {root.code ?? t("Belirtilmedi")}
                    {root.version === "legacy-v1"
                      ? " · " + t("Eski katalog")
                      : ""}
                  </span>
                ))}
                {roots.length > 5 && (
                  <span>
                    <i style={{ background: analysisColors[5] }} />
                    {t("Diğer")}
                  </span>
                )}
              </div>
            </Card>
            <Card
              title={t("Çözüm Kodlarına Göre Ortalama Müdahale Süresi")}
              extra={
                focus && (
                  <Button
                    size="small"
                    icon={<ClearOutlined aria-hidden />}
                    onClick={clearFocus}
                  >
                    {t("Seçimi temizle")}
                  </Button>
                )
              }
            >
              <p className="failure-analysis-caption">
                {t(
                  "Çubuklar dakika cinsindendir. Adet, seçili çözüm koduna sahip tüm iş emirlerini gösterir.",
                )}
              </p>
              {!solutions.length ? (
                <Empty description={t("Analiz için kayıt bulunamadı")} />
              ) : (
                <div className="failure-count-bars failure-solution-bars">
                  {solutions.map((item, index) => (
                    <Tooltip
                      key={item.key}
                      title={`${label("resolutionCode", item.code, item.version)} · ${t("Süre ölçülen iş emri")}: ${item.timedCount}`}
                    >
                      <button
                        type="button"
                        aria-pressed={
                          focus?.field === "resolutionCode" &&
                          focus.key === item.key
                        }
                        className={
                          focus?.field === "resolutionCode" &&
                          focus.key === item.key
                            ? "selected"
                            : undefined
                        }
                        onClick={() =>
                          toggleFocus({
                            field: "resolutionCode",
                            key: item.key,
                          })
                        }
                      >
                        <span className="failure-bar-heading">
                          <span>
                            {label("resolutionCode", item.code, item.version)}
                          </span>
                          <strong>
                            {number(item.averageMinutes)} {t("dk")}
                            <small>
                              {item.count} {t("adet")}
                            </small>
                          </strong>
                        </span>
                        <span className="failure-bar-track">
                          <span
                            style={{
                              width: `${(100 * (item.averageMinutes ?? 0)) / maxMinutes}%`,
                              background:
                                analysisColors[index % analysisColors.length],
                            }}
                          />
                        </span>
                      </button>
                    </Tooltip>
                  ))}
                </div>
              )}
            </Card>
          </div>
          <Card
            className="failure-analysis-table"
            title={t("Özet Kırılım Tablosu")}
            extra={
              <span>
                {rows.length} {t("Kırılım")}
              </span>
            }
          >
            <CompactTable<FailureAnalysisRow>
              rowKey={(row) =>
                JSON.stringify([
                  row.faultCodeVersion,
                  row.reasonCode,
                  row.causeCode,
                  row.rootCauseCode,
                  row.resolutionCode,
                ])
              }
              dataSource={rows}
              columns={columns}
              pagination={{
                current: page,
                pageSize: 10,
                hideOnSinglePage: true,
                onChange: setPage,
              }}
              tableLayout="fixed"
              scroll={{ x: 1220 }}
            />
          </Card>
        </>
      )}
    </section>
  );
}
