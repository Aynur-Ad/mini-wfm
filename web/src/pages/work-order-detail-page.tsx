import { OrderMaterials } from "../inventory/order-materials";
import { OrderSections } from "../work-orders/order-collaboration";
import { NearbyStaffCard } from "../work-orders/nearby-staff-card";
import { OrderLocationCard } from "../work-orders/order-location-card";
import { FaultCodesCard } from "../work-orders/fault-codes-card";
import { needsCompletionCodes } from "../work-orders/fault-codes";
import { PageHeader } from "../components/page-header";
import { BackNavigation } from "../components/back-navigation";
import { useTranslation } from "../i18n/language";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Descriptions,
  Form,
  Input,
  Modal,
  Result,
  Select,
  Space,
  Spin,
  Timeline,
} from "antd";
import { EditOutlined, ReloadOutlined } from "@ant-design/icons";
import { isAxiosError } from "axios";
import { useParams, useLocation, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../api/http";
import { useSession } from "../auth/use-session";
import { TEAMS_QUERY_KEY } from "../hooks/query-keys";
import { OrderForm } from "../work-orders/order-form";
import { PriorityTag, StatusTag } from "../work-orders/order-ui";
import {
  changeWorkOrderStatus,
  getActiveOrderTeams,
  getOrderTeams,
  getWorkOrder,
  getWorkOrderHistory,
  historyKey,
  orderKey,
  ordersKey,
  updateWorkOrder,
} from "../work-orders/work-orders.api";
import {
  actionLabels,
  allowedTransitions,
  canWriteOrders,
  displayDate,
  statusLabels,
} from "../work-orders/work-orders";
import type {
  Status,
  WorkOrder,
  WorkOrderInput,
} from "../work-orders/work-orders";

type ChangeFields = { teamId?: number; reason?: string };

export function WorkOrderDetailPage() {
  const { id } = useParams();
  const valid = Boolean(
    id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)),
  );
  return valid ? <OrderDetails key={id} id={Number(id)} /> : <MissingOrder />;
}

function MissingOrder() {
  const t = useTranslation();
  return (
    <Result
      status="404"
      title={t("İş emri bulunamadı")}
      extra={<BackNavigation />}
    />
  );
}

function OrderDetails({ id }: { id: number }) {
  const t = useTranslation();
  const client = useQueryClient();
  const { account } = useSession();
  const [editing, setEditing] = useState<WorkOrder>();
  const [transition, setTransition] = useState<{
    target: Status;
    version: number;
  }>();
  const [conflict, setConflict] = useState("");
  const [reloading, setReloading] = useState(false);
  const [form] = Form.useForm<ChangeFields>();
  const detail = useQuery({
    queryKey: orderKey(id),
    queryFn: ({ signal }) => getWorkOrder(id, signal),
  });
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const requested = params.get("tab");
  const active =
    requested &&
    ["location", "comments", "attachments", "materials", "history"].includes(
      requested,
    )
      ? requested
      : "overview";
  function selectTab(key: string) {
    const next = new URLSearchParams(params);
    if (key === "overview") next.delete("tab");
    else next.set("tab", key);
    setParams(next, {
      replace: true,
      state: location.state,
      preventScrollReset: true,
    });
  }
  const history = useQuery({
    queryKey: historyKey(id),
    queryFn: ({ signal }) => getWorkOrderHistory(id, signal),
    enabled: detail.isSuccess && active === "history",
  });
  const teams = useQuery({
    queryKey: [TEAMS_QUERY_KEY, "order-options"],
    queryFn: getOrderTeams,
    enabled: detail.isSuccess,
  });
  const assignmentTeams = useQuery({
    queryKey: [
      TEAMS_QUERY_KEY,
      "order-options",
      { isActive: true, hasActiveMembers: true },
    ],
    queryFn: ({ signal }) => getActiveOrderTeams(signal),
    enabled: detail.isSuccess && transition?.target === "ASSIGNED",
  });

  function saved(updated: WorkOrder) {
    setEditing(undefined);
    setTransition(undefined);
    setConflict("");
    client.setQueryData(orderKey(id), updated);
    void client.invalidateQueries({ queryKey: ordersKey });
  }

  function onConflict(error: unknown) {
    if (
      isAxiosError<{ details?: { code?: string }; message?: string }>(error) &&
      error.response?.status === 409 &&
      (error.response.data.details?.code === "WORK_ORDER_VERSION_CONFLICT" ||
        error.response.data.message ===
          "Kayıt siz düzenlerken değişti, sayfayı yenileyin")
    ) {
      setEditing(undefined);
      setTransition(undefined);
      setConflict(
        apiErrorMessage(
          error,
          t("Kayıt değişti. Güncel veriyi yüklemek için Yenile'ye bas."),
        ),
      );
    }
  }

  const edit = useMutation({
    mutationFn: ({
      original,
      input,
    }: {
      original: WorkOrder;
      input: WorkOrderInput;
    }) => {
      const { dueAt, ...changes } = input;
      // Değişmemiş, geçmişteki son tarihi PATCH'e eklemek backend doğrulamasına takılır.
      return updateWorkOrder(id, original.version, {
        ...changes,
        ...(Date.parse(dueAt) !== Date.parse(original.dueAt) ? { dueAt } : {}),
      });
    },
    onSuccess: saved,
    onError: onConflict,
  });
  const change = useMutation({
    mutationFn: ({
      target,
      version,
      values,
    }: {
      target: Status;
      version: number;
      values: ChangeFields;
    }) => changeWorkOrderStatus(id, version, target, values),
    onSuccess: saved,
    onError: (error, { target }) => {
      onConflict(error);
      if (target === "ASSIGNED") {
        form.setFieldValue("teamId", undefined);
        void assignmentTeams.refetch();
      }
    },
  });

  async function refresh() {
    setReloading(true);
    try {
      const result = await detail.refetch();
      if (result.isSuccess) {
        await client.invalidateQueries({ queryKey: historyKey(id) });
        void client.invalidateQueries({ queryKey: [...ordersKey, "list"] });
        setConflict("");
      }
    } finally {
      setReloading(false);
    }
  }

  if (isAxiosError(detail.error) && detail.error.response?.status === 404)
    return <MissingOrder />;
  if (detail.isPending)
    return (
      <div className="order-loading">
        <Spin aria-label={t("İş emri yükleniyor")} />
      </div>
    );
  if (detail.isError && !detail.data)
    return (
      <Result
        status="error"
        title={t("İş emri yüklenemedi")}
        extra={
          <Space>
            <BackNavigation />
            <Button onClick={() => void refresh()} loading={reloading}>
              {t("Yenile")}
            </Button>
          </Space>
        }
      />
    );
  const order = detail.data;
  if (!order) return null;

  const missingCompletionCodes = needsCompletionCodes(order);
  const role = account.data?.role;
  const actions = allowedTransitions(order.status, role);
  const locked =
    Boolean(conflict) || edit.isPending || change.isPending || reloading;
  const teamName = (teamId: number | null) =>
    teamId === null
      ? t("Atanmamış")
      : (teams.data?.find((team) => team.id === teamId)?.name ??
        t("Ekip #{id}", { id: teamId }));

  function openTransition(target: Status, version: number) {
    change.reset();
    form.resetFields();
    setTransition({ target, version });
  }

  return (
    <section className="order-detail" aria-labelledby="order-title">
      <PageHeader
        title={order.title}
        id="order-title"
        className="detail-heading order-detail-heading"
        back="smart"
        crumbs={[
          { label: t("İş Emirleri"), to: "/work-orders" },
          { label: order.code },
        ]}
        prefix={<div className="order-code">{order.code}</div>}
        actions={
          <Space wrap>
            <PriorityTag priority={order.priority} />
            <StatusTag status={order.status} />
          </Space>
        }
      />
      {conflict && (
        <Alert
          className="order-conflict"
          showIcon
          type="warning"
          title={conflict}
          action={
            <Button
              icon={<ReloadOutlined aria-hidden />}
              loading={reloading}
              onClick={() => void refresh()}
            >
              {t("Yenile")}
            </Button>
          }
        />
      )}
      {canWriteOrders(role) && actions.length > 0 && (
        <Space wrap className="order-actions">
          <Button
            icon={<EditOutlined aria-hidden />}
            disabled={locked}
            onClick={() => setEditing(order)}
          >
            {t("Düzenle")}
          </Button>
          {actions.map((target) => (
            <Button
              key={target}
              disabled={locked}
              type={target === actions[0] ? "primary" : "default"}
              danger={target === "CANCELLED"}
              onClick={() => openTransition(target, order.version)}
            >
              {t(actionLabels[target])}
            </Button>
          ))}
        </Space>
      )}

      <OrderSections
        id={id}
        active={active}
        selectTab={selectTab}
        overview={
          <>
            {" "}
            <section className="order-main-card">
              <Descriptions
                bordered
                column={1}
                items={[
                  {
                    key: "team",
                    label: t("Ekip"),
                    children: teamName(order.teamId),
                  },
                  {
                    key: "dueAt",
                    label: t("Bitiş zamanı"),
                    children: displayDate(order.dueAt),
                  },
                  {
                    key: "description",
                    label: t("Açıklama"),
                    children: (
                      <span className="order-description">
                        {order.description || "—"}
                      </span>
                    ),
                  },
                ]}
              />
            </section>
            <FaultCodesCard order={order} />
          </>
        }
        location={
          active === "location" ? (
            <>
              <OrderLocationCard order={order} />
              <NearbyStaffCard order={order} />
            </>
          ) : null
        }
        materials={
          <OrderMaterials id={id} status={order.status} teamId={order.teamId} />
        }
        history={
          <section className="order-history" aria-labelledby="history-title">
            <h2 id="history-title">{t("Durum geçmişi")}</h2>
            {history.isPending ? (
              <Spin aria-label={t("Durum geçmişi yükleniyor")} />
            ) : history.isError ? (
              <Alert
                title={t("Durum geçmişi yüklenemedi")}
                type="error"
                showIcon
                action={
                  <Button onClick={() => void history.refetch()}>
                    {t("Yenile")}
                  </Button>
                }
              />
            ) : history.data.length ? (
              <Timeline
                items={history.data.map((entry) => ({
                  key: entry.id,
                  color: entry.toStatus === "CANCELLED" ? "gray" : "green",
                  content: (
                    <div className="history-entry">
                      <strong>
                        {entry.fromStatus
                          ? `${t(statusLabels[entry.fromStatus])} → ${t(statusLabels[entry.toStatus])}`
                          : t("İş emri oluşturuldu")}
                      </strong>
                      <span>
                        {displayDate(entry.changedAt)} ·{" "}
                        {entry.changedBy.username}
                        {entry.teamId !== null
                          ? ` · ${teamName(entry.teamId)}`
                          : ""}
                      </span>
                      {entry.reason && <p>{entry.reason}</p>}
                    </div>
                  ),
                }))}
              />
            ) : (
              <p>{t("Bu iş emri için henüz durum geçmişi oluşmadı.")}</p>
            )}
          </section>
        }
      />
      {editing && (
        <OrderForm
          order={editing}
          pending={edit.isPending}
          onSave={(input) => edit.mutateAsync({ original: editing, input })}
          onClose={() => setEditing(undefined)}
        />
      )}
      {transition && (
        <Modal
          open
          title={t(actionLabels[transition.target])}
          okText={t(actionLabels[transition.target])}
          cancelText={t("Vazgeç")}
          confirmLoading={change.isPending}
          okButtonProps={{
            danger: transition.target === "CANCELLED",
            disabled:
              (transition.target === "COMPLETED" && missingCompletionCodes) ||
              (transition.target === "ASSIGNED" &&
                (!assignmentTeams.data?.some((team) => team.isActive) ||
                  assignmentTeams.isError)),
          }}
          cancelButtonProps={{ disabled: change.isPending }}
          onCancel={() => {
            if (!change.isPending) setTransition(undefined);
          }}
          onOk={() => form.submit()}
          destroyOnHidden
        >
          <Form<ChangeFields>
            form={form}
            preserve={false}
            layout="vertical"
            onFinish={({ teamId, reason }) => {
              if (transition.target === "COMPLETED" && missingCompletionCodes)
                return;
              change.mutate({
                ...transition,
                values: {
                  ...(transition.target === "ASSIGNED" && { teamId }),
                  ...(transition.target === "CANCELLED" && {
                    reason: reason?.trim(),
                  }),
                },
              });
            }}
          >
            {change.isError && (
              <Alert
                type="error"
                showIcon
                title={apiErrorMessage(change.error)}
              />
            )}
            {transition.target === "COMPLETED" && missingCompletionCodes ? (
              <Alert
                type="warning"
                showIcon
                title={t("Kök Neden Kodu ve Çözüm Kodu seçilmelidir")}
                description={t(
                  "İş emrini tamamlamadan önce eksik kodları düzenleyip kaydedin.",
                )}
                action={
                  <Button
                    onClick={() => {
                      setTransition(undefined);
                      setEditing(order);
                    }}
                  >
                    {t("Kodları düzenle")}
                  </Button>
                }
              />
            ) : transition.target === "ASSIGNED" ? (
              <>
                {assignmentTeams.isError && (
                  <Alert
                    title={t("Ekipler yüklenemedi")}
                    type="error"
                    action={
                      <Button onClick={() => void assignmentTeams.refetch()}>
                        {t("Yenile")}
                      </Button>
                    }
                  />
                )}
                <Form.Item
                  name="teamId"
                  label={t("Ekip")}
                  rules={[
                    { required: true, message: t("Atanacak ekibi seçin.") },
                  ]}
                >
                  <Select
                    showSearch
                    optionFilterProp="label"
                    loading={assignmentTeams.isPending}
                    placeholder={t("Atamaya uygun ekip seç")}
                    notFoundContent={t("Atamaya uygun ekip bulunamadı")}
                    options={assignmentTeams.data
                      ?.filter((team) => team.isActive)
                      .map((team) => ({ value: team.id, label: team.name }))}
                  />
                </Form.Item>
              </>
            ) : transition.target === "CANCELLED" ? (
              <Form.Item
                name="reason"
                label={t("İptal nedeni")}
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: t("İptal nedenini girin."),
                  },
                  { max: 500 },
                ]}
              >
                <Input.TextArea rows={3} maxLength={500} showCount />
              </Form.Item>
            ) : (
              <p>
                {t("İş emrinin durumu {status} olarak güncellenecek.", {
                  status: t(statusLabels[transition.target]),
                })}
              </p>
            )}
          </Form>
        </Modal>
      )}
    </section>
  );
}
