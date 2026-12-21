import { CompactTable, FilterToggle } from "../responsive/compact-table";
import { useId } from "react";
import "./leaves.css";
import "../forms-polish.css";
import { leaveActions } from "./leave-policy";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams, useParams, useLocation } from "react-router-dom";
import {
  Alert,
  Button,
  DatePicker,
  Descriptions,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Spin,
} from "antd";
import {
  ArrowLeftOutlined,
  CalendarOutlined,
  CheckOutlined,
  CloseOutlined,
  EyeOutlined,
  FilterOutlined,
  PlusOutlined,
  ReloadOutlined,
  StopOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { isAxiosError } from "axios";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { readReturnInfo } from "../navigation/navigation-state";
import { useReturnNavigate } from "../navigation/use-smart-navigation";
import { useSession } from "../auth/use-session";
import { http } from "../api/http";
import {
  getLeaves,
  getLeave,
  createLeave,
  decideLeave,
  leaveFilters,
  leaveKeys,
} from "./leaves.api";
import type { Leave, LeaveInput, LeaveStatus } from "./leaves.api";
import { useLeaveText } from "./leaves-text";
const statuses: Record<LeaveStatus, string> = {
  PENDING: "Bekliyor",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  CANCELLED: "İptal",
  EXPIRED: "Süresi doldu",
};
const types: Record<string, string> = {
  ANNUAL: "Yıllık",
  SICK: "Hastalık",
  UNPAID: "Ücretsiz",
  OTHER: "Diğer",
};
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul" }).format(
    new Date(),
  );
function date(value: string) {
  return value && dayjs(value).isValid()
    ? dayjs(value).format("DD.MM.YYYY")
    : "—";
}
function errorText(e: unknown) {
  if (isAxiosError(e)) {
    const message: unknown = e.response?.data?.message;
    if (typeof message === "string") return message;
    if (Array.isArray(message)) return message.join(" · ");
  }
  return "İşlem tamamlanamadı. Yeniden deneyin.";
}
function usePeople(enabled = true) {
  return useQuery({
    queryKey: ["leave-people"],
    enabled,
    queryFn: async () => {
      const all: { id: number; firstName: string; lastName: string }[] = [];
      for (let page = 1; ; page++) {
        const { data } = await http.get<{ data: typeof all; total: number }>(
          "/workforce-users",
          { params: { page, limit: 100, isActive: true } },
        );
        all.push(...data.data);
        if (!data.data.length || all.length >= data.total) return all;
      }
    },
  });
}
function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  const t = useLeaveText();
  return (
    <span className={"leave-status leave-status--" + status.toLowerCase()}>
      <span aria-hidden="true" />
      {t(statuses[status])}
    </span>
  );
}
export function LeaveActions({
  row,
  compact = false,
}: {
  row: Leave;
  compact?: boolean;
}) {
  const t = useLeaveText(),
    role = useSession().account.data?.role,
    client = useQueryClient();
  const [action, setAction] = useState<string>();
  const [note, setNote] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      decideLeave(row.id, action as "approve" | "reject" | "cancel", note),
    onSuccess: async () => {
      setAction(undefined);
      setNote("");
      await client.invalidateQueries({ queryKey: leaveKeys });
      await client.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const labels: Record<string, string> = {
    approve: "Onayla",
    reject: "Reddet",
    cancel: "İptal et",
  };
  const icons = {
    approve: <CheckOutlined aria-hidden />,
    reject: <CloseOutlined aria-hidden />,
    cancel: <StopOutlined aria-hidden />,
  };
  return (
    <>
      <Space size={6} wrap>
        {leaveActions(role, row).map((a) => (
          <Button
            key={a}
            size={compact ? "small" : "middle"}
            type={a === "approve" ? "primary" : "default"}
            danger={a === "reject"}
            icon={icons[a as keyof typeof icons]}
            onClick={() => {
              mutation.reset();
              setAction(a);
            }}
          >
            {t(labels[a])}
          </Button>
        ))}
      </Space>
      <Modal
        className="leave-decision-modal"
        title={action ? t(labels[action]) : ""}
        open={!!action}
        onCancel={() => setAction(undefined)}
        onOk={() => mutation.mutate()}
        confirmLoading={mutation.isPending}
        okText={action ? t(labels[action]) : ""}
        cancelText={t("Vazgeç")}
        okButtonProps={{
          disabled: action === "reject" && !note.trim(),
          danger: action === "reject" || action === "cancel",
        }}
      >
        {mutation.isError && (
          <Alert type="error" showIcon title={errorText(mutation.error)} />
        )}{" "}
        {action === "reject" ? (
          <Form layout="vertical">
            <Form.Item
              label={t("Ret notu")}
              required
              extra={t("Ret gerekçesini açıklayın.")}
            >
              <Input.TextArea
                aria-label={t("Ret notu")}
                placeholder={t("Ret gerekçesini açıklayın.")}
                autoSize={{ minRows: 3, maxRows: 6 }}
                maxLength={500}
                showCount
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Form.Item>
          </Form>
        ) : (
          <p className="leave-decision-copy">{t("İşleme devam edilsin mi?")}</p>
        )}
      </Modal>
    </>
  );
}
export function LeavesPanel({
  workforceUserId,
  personName,
}: {
  workforceUserId?: number;
  personName?: string;
}) {
  const dateId = useId();
  const t = useLeaveText(),
    navigate = useReturnNavigate(),
    [params, updateParams] = useSearchParams(),
    filters = leaveFilters(params, workforceUserId);
  const location = useLocation();
  const setParams = (change: (params: URLSearchParams) => URLSearchParams) =>
    updateParams(change, {
      state: location.state,
      replace: !!workforceUserId,
      preventScrollReset: !!workforceUserId,
    });
  const role = useSession().account.data?.role,
    client = useQueryClient(),
    people = usePeople(!personName);
  const [open, setOpen] = useState(false),
    [form] = Form.useForm();
  const query = useQuery({
    queryKey: [...leaveKeys, filters],
    queryFn: ({ signal }) => getLeaves(filters, signal),
  });
  const mutation = useMutation({
    mutationFn: createLeave,
    onSuccess: async () => {
      setOpen(false);
      form.resetFields();
      await client.invalidateQueries({ queryKey: leaveKeys });
      await client.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  function filter(key: string, value: string | undefined) {
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.delete("onDate");
      next.delete("page");
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  const createButton =
    role && role !== "VIEWER" ? (
      <Button
        type="primary"
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          mutation.reset();
          form.setFieldsValue({ workforceUserId });
          setOpen(true);
        }}
      >
        {t("Yeni izin talebi")}
      </Button>
    ) : null;
  return (
    <div
      className={
        "leaves-panel" + (workforceUserId ? " leaves-panel--embedded" : "")
      }
    >
      {!workforceUserId ? (
        <>
          <PageHeader
            title={t("İzinler")}
            crumbs={[{ label: t("İzinler") }]}
            actions={createButton}
            className="leaves-heading"
          />
          <p className="leaves-page-description">
            {t("Personelin izin taleplerini ve onay süreçlerini yönetin.")}
          </p>
        </>
      ) : (
        <div className="leaves-embedded-heading">
          <strong>{t("İzin talepleri")}</strong>
          {createButton}
        </div>
      )}
      <div className="leaves-filter-card">
        <FilterToggle
          count={
            [
              filters.status,
              !workforceUserId && filters.workforceUserId,
              filters.from || filters.to,
            ].filter(Boolean).length
          }
        />
        <div className="leaves-filter-fields">
          <label className="leaves-filter-field">
            <span>{t("Durum")}</span>
            <Select
              aria-label={t("Durum")}
              placeholder={t("Durum")}
              allowClear
              value={filters.status}
              options={Object.entries(statuses).map(([value, label]) => ({
                value,
                label: t(label),
              }))}
              onChange={(v) => filter("status", v)}
            />
          </label>
          {!workforceUserId && (
            <label className="leaves-filter-field">
              <span>{t("Personel")}</span>
              <Select
                aria-label={t("Personel")}
                placeholder={t("Personel")}
                allowClear
                showSearch
                optionFilterProp="label"
                value={filters.workforceUserId}
                loading={people.isPending}
                options={people.data?.map((p) => ({
                  value: p.id,
                  label: p.firstName + " " + p.lastName,
                }))}
                onChange={(v) =>
                  filter("workforceUserId", v ? String(v) : undefined)
                }
              />
            </label>
          )}
          <div className="leaves-filter-field leaves-filter-field--dates">
            <span>{t("Tarih aralığı")}</span>
            <label className="access-label" htmlFor={dateId + "-start"}>
              {t("Başlangıç tarihi")}
            </label>
            <label className="access-label" htmlFor={dateId + "-end"}>
              {t("Bitiş tarihi")}
            </label>
            <DatePicker.RangePicker
              id={{ start: dateId + "-start", end: dateId + "-end" }}
              format="DD.MM.YYYY"
              placeholder={[t("Başlangıç tarihi"), t("Bitiş tarihi")]}
              value={
                filters.from && filters.to
                  ? [dayjs(filters.from), dayjs(filters.to)]
                  : null
              }
              onChange={(v) =>
                setParams((p) => {
                  const n = new URLSearchParams(p);
                  n.delete("page");
                  n.delete("onDate");
                  if (v?.[0] && v[1]) {
                    n.set("from", v[0].format("YYYY-MM-DD"));
                    n.set("to", v[1].format("YYYY-MM-DD"));
                  } else {
                    n.delete("from");
                    n.delete("to");
                  }
                  return n;
                })
              }
            />
          </div>
        </div>
        <div className="leaves-filter-actions">
          <Button
            icon={<FilterOutlined aria-hidden />}
            onClick={() =>
              setParams((p) => {
                const n = new URLSearchParams(p);
                for (const k of [
                  "status",
                  "workforceUserId",
                  "from",
                  "to",
                  "onDate",
                  "page",
                ])
                  n.delete(k);
                return n;
              })
            }
          >
            {t("Filtreleri temizle")}
          </Button>
          <Button
            icon={<ReloadOutlined aria-hidden />}
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            {t("Yenile")}
          </Button>
        </div>
      </div>
      {query.isError && (
        <Alert
          type="error"
          showIcon
          title={errorText(query.error)}
          action={
            <Button onClick={() => void query.refetch()}>
              {t("Yeniden dene")}
            </Button>
          }
        />
      )}
      <div className="leaves-table-card">
        <CompactTable<Leave>
          embedded={!!workforceUserId}
          rowKey="id"
          loading={query.isPending}
          dataSource={query.data?.data}
          scroll={{ x: 950 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t("Henüz izin talebi bulunmuyor")}
              />
            ),
          }}
          onRow={(row) => ({
            className: "leave-table-row",
            onClick: (event) => {
              if (
                event.target instanceof Element &&
                event.target.closest(
                  'a,button,input,[role="button"],[role="dialog"]',
                )
              )
                return;
              void navigate("/leaves/" + row.id);
            },
          })}
          pagination={{
            current: filters.page,
            total: query.data?.total,
            pageSize: 10,
            showSizeChanger: false,
            onChange: (page) =>
              setParams((p) => {
                const n = new URLSearchParams(p);
                n.set("page", String(page));
                return n;
              }),
          }}
          columns={[
            {
              title: t("Personel"),
              key: "person",
              render: (_, row) => (
                <ReturnLink
                  className="leave-person-link"
                  to={"/leaves/" + row.id}
                >
                  {row.personName}
                </ReturnLink>
              ),
            },
            {
              title: t("Tür"),
              dataIndex: "type",
              render: (value: string) => t(types[value] ?? value),
            },
            {
              title: t("Tarih aralığı"),
              render: (_, row) => (
                <span className="leave-date-range">
                  {date(row.startDate)} – {date(row.endDate)}
                </span>
              ),
            },
            {
              title: t("İş günü"),
              dataIndex: "workdays",
              align: "center",
              render: (value) => (
                <span className="leave-workdays">{value}</span>
              ),
            },
            {
              title: t("Durum"),
              dataIndex: "status",
              render: (status: LeaveStatus) => (
                <LeaveStatusBadge status={status} />
              ),
            },
            { title: t("Talebi giren"), dataIndex: "createdByName" },
            {
              title: t("İşlem"),
              key: "actions",
              render: (_, row) => (
                <Space size={6}>
                  <ReturnLink
                    to={"/leaves/" + row.id}
                    aria-label={t("Detaya git") + ": " + row.personName}
                    className="leave-detail-link"
                    title={t("Detaya git")}
                  >
                    <EyeOutlined aria-hidden />
                  </ReturnLink>
                  <LeaveActions row={row} compact />
                </Space>
              ),
            },
          ]}
        />
      </div>
      <Modal
        width={600}
        className="leave-request-modal"
        title={
          <span className="leave-modal-title">
            <span className="leave-modal-title-icon">
              <CalendarOutlined aria-hidden />
            </span>
            {t("Yeni izin talebi")}
          </span>
        }
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={mutation.isPending}
        okText={t("Oluştur")}
        cancelText={t("Vazgeç")}
      >
        <p className="leave-modal-description">
          {t("Personel ve izin bilgilerini doldurun.")}
        </p>
        <Form
          form={form}
          layout="vertical"
          onFinish={(v: LeaveInput & { dates: [dayjs.Dayjs, dayjs.Dayjs] }) =>
            mutation.mutate({
              workforceUserId: v.workforceUserId,
              type: v.type,
              startDate: v.dates[0].format("YYYY-MM-DD"),
              endDate: v.dates[1].format("YYYY-MM-DD"),
              reason: v.reason,
            })
          }
        >
          {mutation.isError && (
            <Alert type="error" showIcon title={errorText(mutation.error)} />
          )}{" "}
          {!personName && people.isError && (
            <Alert
              type="error"
              showIcon
              title={errorText(people.error)}
              action={
                <Button onClick={() => void people.refetch()}>
                  {t("Yeniden dene")}
                </Button>
              }
            />
          )}
          <div className="leave-form-grid">
            <Form.Item
              name="workforceUserId"
              label={t("Personel")}
              rules={[{ required: true, message: t("Personel seçin") }]}
            >
              <Select
                aria-label={t("Personel")}
                placeholder={t("Personel seçin")}
                showSearch
                optionFilterProp="label"
                disabled={!!workforceUserId}
                loading={!personName && people.isPending}
                options={
                  personName
                    ? [{ value: workforceUserId, label: personName }]
                    : people.data?.map((p) => ({
                        value: p.id,
                        label: p.firstName + " " + p.lastName,
                      }))
                }
              />
            </Form.Item>
            <Form.Item
              name="type"
              label={t("İzin türü")}
              rules={[{ required: true, message: t("İzin türünü seçin") }]}
            >
              <Select
                aria-label={t("İzin türü")}
                placeholder={t("İzin türünü seçin")}
                options={Object.entries(types).map(([value, label]) => ({
                  value,
                  label: t(label),
                }))}
              />
            </Form.Item>
          </div>
          <Form.Item
            name="dates"
            label={t("Tarih aralığı")}
            rules={[{ required: true, message: t("Tarih aralığını seçin") }]}
          >
            <DatePicker.RangePicker
              format="DD.MM.YYYY"
              placeholder={[t("Başlangıç tarihi"), t("Bitiş tarihi")]}
              disabledDate={(d) => d.format("YYYY-MM-DD") < today()}
            />
          </Form.Item>
          <Form.Item name="reason" label={t("Açıklama")}>
            <Input.TextArea
              placeholder={t("İzin talebine ilişkin açıklama yazın.")}
              autoSize={{ minRows: 3, maxRows: 6 }}
              maxLength={500}
              showCount
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
export function LeavesPage() {
  return (
    <section className="leaves-page">
      <LeavesPanel />
    </section>
  );
}
export function PersonLeaves({ id, name }: { id: number; name?: string }) {
  return <LeavesPanel workforceUserId={id} personName={name} />;
}
export function LeaveDetailPage() {
  const t = useLeaveText(),
    id = Number(useParams().id),
    location = useLocation(),
    origin = readReturnInfo(location.state),
    backTo =
      origin && /^\/leaves(?:[?#]|$)/.test(origin.url) ? origin.url : "/leaves";
  const valid = Number.isSafeInteger(id) && id > 0;
  const query = useQuery({
    queryKey: [...leaveKeys, id],
    queryFn: ({ signal }) => getLeave(id, signal),
    enabled: valid,
  });
  const row = query.data;
  return (
    <section className="leave-detail-page">
      <PageHeader
        title={t("İzin talebi detayı")}
        crumbs={[
          { label: t("İzinler"), to: backTo },
          { label: t("İzin talebi detayı") },
        ]}
        actions={
          <>
            <ReturnLink className="leave-back-link" to={backTo}>
              <ArrowLeftOutlined aria-hidden />
              {t("İzinlere dön")}
            </ReturnLink>
            {row && <LeaveActions row={row} />}
          </>
        }
      />
      {valid && query.isPending ? (
        <div className="leave-detail-card leave-detail-loading">
          <Spin aria-label={t("İzin talebi yükleniyor")} />
        </div>
      ) : query.isError || !row ? (
        <Alert
          type="error"
          showIcon
          title={
            !valid ||
            (isAxiosError(query.error) && query.error.response?.status === 404)
              ? t("İzin talebi bulunamadı")
              : errorText(query.error)
          }
          action={
            valid ? (
              <Button onClick={() => void query.refetch()}>
                {t("Yeniden dene")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <article className="leave-detail-card">
          <header className="leave-person-overview">
            <span className="leave-person-avatar">
              <UserOutlined aria-hidden />
            </span>
            <div>
              <span className="leave-eyebrow">{t("Personel")}</span>
              <h2>{row.personName}</h2>
            </div>
            <LeaveStatusBadge status={row.status} />
          </header>
          <Descriptions
            className="leave-descriptions"
            layout="vertical"
            column={{ xs: 1, sm: 2, lg: 3 }}
            colon={false}
            items={[
              {
                key: "type",
                label: t("İzin türü"),
                children: t(types[row.type] ?? row.type),
              },
              {
                key: "dates",
                label: t("Tarih aralığı"),
                children: (
                  <span className="leave-date-range">
                    {date(row.startDate)} – {date(row.endDate)}
                  </span>
                ),
              },
              { key: "workdays", label: t("İş günü"), children: row.workdays },
              {
                key: "creator",
                label: t("Talebi giren"),
                children: row.createdByName || "—",
              },
              {
                key: "reason",
                label: t("Açıklama"),
                children: (
                  <span className="leave-long-text">
                    {row.reason?.trim() || "—"}
                  </span>
                ),
                span: { xs: 1, sm: 2, lg: 2 },
              },
              {
                key: "note",
                label: t("Karar notu"),
                children: (
                  <span className="leave-long-text">
                    {row.decisionNote?.trim() || "—"}
                  </span>
                ),
                span: { xs: 1, sm: 2, lg: 3 },
              },
            ]}
          />
        </article>
      )}
    </section>
  );
}
