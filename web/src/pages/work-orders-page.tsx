import { useSearchParams } from "react-router-dom";
import { dashboardOrderFilters } from "../utils/dashboard-filters";
import { PageHeader } from "../components/page-header";
import {
  useWorkspaceOrders,
  useWorkspaceTeams,
} from "../hooks/use-workspace-records";
import { useTableView } from "../hooks/use-table-view";
import { useOrderFields } from "../hooks/use-table-fields";
import { DateRangeControl } from "../components/column-menu";
import { useListDensity } from "../hooks/use-list-density";
import { ListToolbar } from "../components/list-toolbar";
import type { Translator } from "../i18n/messages";
import { useTranslation } from "../i18n/language";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Segmented, Input, Select, Table, Tag } from "antd";
import type { TableColumnsType } from "antd";
import {
  ClockCircleOutlined,
  ProfileOutlined,
  SyncOutlined,
  TeamOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { ReturnLink as Link } from "../components/return-link";
import { useReturnNavigate } from "../navigation/use-smart-navigation";
import { useSession } from "../auth/use-session";
import { createWorkOrder, ordersKey } from "../work-orders/work-orders.api";
import { OrderForm } from "../work-orders/order-form";
import { PriorityLabel, PriorityTag, StatusTag } from "../work-orders/order-ui";
import {
  canWriteOrders,
  displayDate,
  priorityOptions,
  statusOptions,
} from "../work-orders/work-orders";
import type { WorkOrderListItem } from "../work-orders/work-orders";

function getColumns(t: Translator): TableColumnsType<WorkOrderListItem> {
  return [
    {
      title: t("İş emri"),
      key: "order",
      render: (_, row) => (
        <Link className="record-identity" to={`/work-orders/${row.id}`}>
          <strong>{row.title}</strong>
          <small className="order-code">{row.code}</small>
        </Link>
      ),
    },
    {
      title: t("Öncelik"),
      key: "priority",
      render: (_, row) => <PriorityTag priority={row.priority} />,
    },
    {
      title: t("Durum"),
      key: "status",
      render: (_, row) => <StatusTag status={row.status} />,
    },
    {
      title: t("Ekip"),
      key: "team",
      render: (_, row) => row.team?.name ?? t("Atanmamış"),
    },
    {
      title: t("Bitiş zamanı"),
      key: "dueAt",
      render: (_, row) => displayDate(row.dueAt),
    },
    {
      title: t("Termin durumu"),
      key: "deadline",
      render: (_, row) => (
        <Tag
          className="deadline-chip"
          data-state={
            row.isOverdue
              ? "late"
              : row.status === "COMPLETED" || row.status === "CANCELLED"
                ? "closed"
                : "onTime"
          }
        >
          {t(
            row.isOverdue
              ? "Gecikti"
              : row.status === "COMPLETED" || row.status === "CANCELLED"
                ? "Kapandı"
                : "Süresi dolmadı",
          )}
        </Tag>
      ),
    },
  ];
}

export function WorkOrdersPage() {
  const density = useListDensity();
  const t = useTranslation();
  const navigate = useReturnNavigate();
  const client = useQueryClient();
  const { account } = useSession();
  const [creating, setCreating] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlFilters = dashboardOrderFilters(searchParams);
  const hasUrlFilters = Object.keys(urlFilters).length > 0;
  const orders = useWorkspaceOrders(urlFilters);
  const teams = useWorkspaceTeams();
  const fields = useOrderFields(teams.data ?? []);
  const table = useTableView(orders.data ?? [], fields, ["order"]);
  const create = useMutation({
    mutationFn: createWorkOrder,
    onSuccess: (created) => {
      setCreating(false);
      void client.invalidateQueries({ queryKey: ordersKey });
      void navigate(`/work-orders/${created.id}`);
    },
  });
  const selectedStatuses = table.filters.status?.values ?? [];
  const selectedDeadlines = table.filters.deadline?.values ?? [];
  let quickView = "custom";
  if (
    table.filters.status?.values === undefined &&
    table.filters.deadline?.values === undefined
  )
    quickView = "all";
  else if (
    table.filters.status?.values === undefined &&
    selectedDeadlines.length === 1 &&
    selectedDeadlines[0] === "overdue"
  )
    quickView = "late";
  else if (
    table.filters.deadline?.values === undefined &&
    selectedStatuses.length === 1 &&
    selectedStatuses[0] === "IN_PROGRESS"
  )
    quickView = "progress";
  if (hasUrlFilters) quickView = urlFilters.overdue ? "late" : "custom";
  const hasFilters = table.active || hasUrlFilters;
  function clearFilters() {
    table.clear();
    if (hasUrlFilters) setSearchParams({});
  }
  const rows = orders.data ? table.rows : undefined;
  const setChoices = (key: string, values: string[]) => {
    if (hasUrlFilters) setSearchParams({});
    table.setFilter(key, { values: values.length ? values : undefined });
  };
  const stats = [
    {
      label: t("İş Emirleri"),
      value: rows?.length,
      icon: <ProfileOutlined />,
    },
    {
      label: t("Aktif ekipler"),
      value: teams.data?.filter((team) => team.isActive).length,
      icon: <TeamOutlined />,
    },
    {
      label: t("Devam ediyor"),
      value: rows?.filter((row) => row.status === "IN_PROGRESS").length,
      icon: <SyncOutlined />,
    },
    {
      label: t("Gecikti"),
      value: rows?.filter((row) => row.isOverdue).length,
      icon: <ClockCircleOutlined />,
      late: true,
    },
  ];

  return (
    <section className="workspace-list-page" aria-labelledby="orders-title">
      <PageHeader
        title={t("İş Emirleri")}
        id="orders-title"
        actions={
          canWriteOrders(account.data?.role) && (
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined aria-hidden />}
              onClick={() => setCreating(true)}
            >
              {t("Yeni İş Emri")}
            </Button>
          )
        }
      />
      <dl className="order-summary">
        {stats.map(({ label, value, icon, late }) => (
          <div
            key={label}
            className={late ? "summary-card summary-late" : "summary-card"}
          >
            <dt>
              <span className="summary-icon" aria-hidden="true">
                {icon}
              </span>
              {label}
            </dt>
            <dd>{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
      <div
        className="workspace-filters integrated-toolbar"
        role="group"
        aria-label={t("İş emri filtreleri")}
      >
        <div className="filter-field">
          <label htmlFor="orders-search">{t("Ara")}</label>
          <Input.Search
            id="orders-search"
            aria-label={t("İş emri ara")}
            value={table.search}
            onChange={(event) => table.setSearch(event.target.value)}
            onSearch={(value) => table.setSearch(value)}
            placeholder={t("Kod veya başlık ara")}
            allowClear
            enterButton={<SearchOutlined aria-label={t("Ara")} />}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="orders-status">{t("Durum")}</label>
          <Select
            id="orders-status"
            aria-label={t("Durum")}
            mode="multiple"
            allowClear
            placeholder={t(
              table.filters.status?.values?.length === 0 ? "Hiçbiri" : "Tümü",
            )}
            options={statusOptions(t)}
            value={table.filters.status?.values ?? urlFilters.status ?? []}
            onChange={(values) => setChoices("status", values)}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="orders-priority">{t("Öncelik")}</label>
          <Select
            mode="multiple"
            id="orders-priority"
            aria-label={t("Öncelik")}
            allowClear
            placeholder={t(
              table.filters.priority?.values?.length === 0 ? "Hiçbiri" : "Tümü",
            )}
            optionFilterProp="searchLabel"
            options={priorityOptions(t).map((option) => ({
              ...option,
              searchLabel: option.label,
              label: <PriorityLabel priority={option.value} />,
            }))}
            value={table.filters.priority?.values ?? []}
            onChange={(values) => setChoices("priority", values)}
          />
        </div>
        <div className="filter-field">
          <label htmlFor="orders-team">{t("Ekip")}</label>
          <Select
            mode="multiple"
            id="orders-team"
            aria-label={t("Ekip")}
            loading={teams.isPending}
            showSearch
            optionFilterProp="label"
            allowClear
            placeholder={t(
              table.filters.team?.values?.length === 0 ? "Hiçbiri" : "Tümü",
            )}
            options={fields.find((field) => field.key === "team")?.options}
            value={
              table.filters.team?.values ??
              (urlFilters.teamId ? [String(urlFilters.teamId)] : [])
            }
            onChange={(values) => setChoices("team", values)}
          />
        </div>
        <div className="filter-field date-toolbar-field">
          <label>{t("Bitiş zamanı")}</label>
          <DateRangeControl
            label={t("Bitiş zamanı")}
            value={table.filters.dueAt}
            onChange={(value) => table.setFilter("dueAt", value)}
          />
        </div>
        <div className="filter-footer">
          <Segmented
            aria-label={t("İş emri görünümü")}
            value={quickView}
            options={[
              { value: "all", label: t("Tümü") },
              { value: "progress", label: t("Devam ediyor") },
              { value: "late", label: t("Gecikenler") },
              ...(quickView === "custom"
                ? [{ value: "custom", label: t("Özel filtre") }]
                : []),
            ]}
            onChange={(v) => {
              if (v === "custom") return;
              if (hasUrlFilters) setSearchParams({});
              table.setFilter("status", {
                values: v === "progress" ? ["IN_PROGRESS"] : undefined,
              });
              table.setFilter("deadline", {
                values: v === "late" ? ["overdue"] : undefined,
              });
            }}
          />
          {hasFilters && (
            <Button onClick={clearFilters}>{t("Filtreleri temizle")}</Button>
          )}
        </div>
      </div>
      {hasUrlFilters && (
        <Alert
          type="info"
          title={t("Ana sayfa filtresi uygulandı")}
          description={
            urlFilters.completedOn
              ? t("Tamamlanma günü: {date}", { date: urlFilters.completedOn })
              : undefined
          }
          action={
            <Button onClick={clearFilters}>{t("Filtreleri temizle")}</Button>
          }
        />
      )}
      {teams.isError && (
        <Alert
          type="warning"
          showIcon
          title={t("Ekip filtresi yüklenemedi")}
          action={
            <Button onClick={() => void teams.refetch()}>{t("Yenile")}</Button>
          }
        />
      )}
      {orders.isError ? (
        <Alert
          type="error"
          showIcon
          title={t("İş emirleri yüklenemedi")}
          action={
            <Button onClick={() => void orders.refetch()}>{t("Yenile")}</Button>
          }
        />
      ) : (
        <Table<WorkOrderListItem>
          size={density.compact ? "small" : "middle"}
          title={() => <ListToolbar total={rows?.length} {...density} />}
          rowKey="id"
          columns={table.decorate(getColumns(t))}
          dataSource={table.rows}
          loading={orders.isFetching}
          rowClassName={(row) => (row.isOverdue ? "order-overdue" : "")}
          scroll={{ x: 850 }}
          locale={{
            emptyText: t("Seçili filtrelerle eşleşen iş emri bulunamadı."),
          }}
          pagination={table.pagination}
        />
      )}
      {creating && (
        <OrderForm
          pending={create.isPending}
          onSave={(input) => create.mutateAsync(input)}
          onClose={() => setCreating(false)}
        />
      )}
    </section>
  );
}
