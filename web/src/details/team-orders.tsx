import { useQuery } from "@tanstack/react-query";
import {
  Input,
  Checkbox,
  Select,
  Space,
  Pagination,
  Empty,
  Button,
  Tag,
} from "antd";
import { useTranslation } from "../i18n/language";
import { ReturnLink } from "../components/return-link";
import { usePageState } from "../navigation/use-page-state";
import { listKey, listWorkOrders } from "../work-orders/work-orders.api";
import {
  statusLabels,
  priorityLabels,
  displayDate,
  type Filters,
  type Priority,
  type Status,
} from "../work-orders/work-orders";
import { StatusTag, PriorityTag } from "../work-orders/order-ui";
import { Metrics, Feedback } from "./shared";
import { useLabels } from "./use-detail-tab";
import type { TeamDetail } from "../types";

function useOrders(filters: Filters) {
  return useQuery({
    queryKey: listKey(filters),
    queryFn: ({ signal }) => listWorkOrders(filters, signal),
  });
}
export function TeamMetrics({
  team,
  count,
}: {
  team: TeamDetail;
  count: number;
}) {
  const l = useLabels();
  const q = useOrders({
    page: 1,
    limit: 1,
    teamId: team.id,
    status: ["OPEN", "ASSIGNED", "IN_PROGRESS"],
    table: "{}",
  });
  return (
    <>
      <Metrics
        items={[
          [l("Toplam personel", "Total members"), team.members.length],
          [l("Aktif personel", "Active members"), count],
          [l("Açık iş emri", "Open orders"), q.data?.total ?? "—"],
          [
            l("Geciken iş emri", "Overdue orders"),
            q.data?.summary?.overdue ?? "—",
          ],
        ]}
      />
      <Feedback query={q} />
    </>
  );
}
export function TeamOrders({ id }: { id: number }) {
  const t = useTranslation(),
    l = useLabels();
  const initial = { page: 1, limit: 6, teamId: id };
  const [state, set] = usePageState<Filters>("team-orders-" + id, initial);
  const q = useOrders(state);
  function update(values: Partial<Filters>) {
    set({ ...state, ...values, page: 1 });
  }
  return (
    <>
      <div className="record-tools">
        <Input.Search
          key={state.search}
          allowClear
          maxLength={100}
          defaultValue={state.search}
          placeholder={l("Kod veya başlık ara", "Search code or title")}
          aria-label={l("İş emri ara", "Search orders")}
          onSearch={(s) => update({ search: s.trim() || undefined })}
        />
        <Select
          mode="multiple"
          allowClear
          aria-label={t("Durum")}
          placeholder={t("Durum")}
          value={state.status ?? []}
          onChange={(v: Status[]) =>
            update({ status: v.length ? v : undefined })
          }
          options={Object.entries(statusLabels).map(([value, label]) => ({
            value,
            label: t(label),
          }))}
        />
        <Select
          allowClear
          aria-label={t("Öncelik")}
          placeholder={t("Öncelik")}
          value={state.priority}
          onChange={(priority: Priority) => update({ priority })}
          options={Object.entries(priorityLabels).map(([value, label]) => ({
            value,
            label: t(label),
          }))}
        />
        <Checkbox
          checked={!!state.overdue}
          onChange={(e) => update({ overdue: e.target.checked || undefined })}
        >
          {l("Yalnızca gecikenler", "Overdue only")}
        </Checkbox>
        <Button onClick={() => set(initial)}>
          {l("Filtreleri temizle", "Clear filters")}
        </Button>
      </div>
      <div className="record-summary">
        <strong>
          {l("Sonuç", "Results")} · {q.data?.total ?? "—"}
        </strong>
        <ReturnLink to={"/work-orders?teamId=" + id}>
          {l("Ekibin tüm iş emirleri", "All team orders")}
        </ReturnLink>
      </div>
      <Feedback query={q} />
      {q.data && !q.data.data.length && (
        <Empty description={l("İş emri bulunamadı", "No orders found")} />
      )}
      <ul className="record-list">
        {q.data?.data.map((row) => (
          <li key={row.id}>
            <ReturnLink to={"/work-orders/" + row.id}>
              {row.code} · {row.title}
            </ReturnLink>
            <Space wrap>
              <StatusTag status={row.status} />
              <PriorityTag priority={row.priority} />
              {row.isOverdue && (
                <Tag color="red">{l("Gecikti", "Overdue")}</Tag>
              )}
            </Space>
            <span>
              {l("Bitiş", "Due")} · {displayDate(row.dueAt)}
            </span>
          </li>
        ))}
      </ul>
      <Pagination
        simple
        hideOnSinglePage
        total={q.data?.total ?? 0}
        current={state.page}
        pageSize={state.limit}
        onChange={(page) => set({ ...state, page })}
      />
    </>
  );
}
