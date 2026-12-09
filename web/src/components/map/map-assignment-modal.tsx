import { useState } from "react";
import { Alert, Button, Form, Modal, Select, Spin, message } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useTranslation } from "../../i18n/language";
import { apiErrorMessage } from "../../api/http";
import {
  changeWorkOrderStatus,
  getActiveOrderTeams,
  getWorkOrder,
  orderKey,
  ordersKey,
} from "../../work-orders/work-orders.api";
import { statusLabels } from "../../work-orders/work-orders";

export function MapAssignmentModal({
  orderId,
  onClose,
}: {
  orderId: number;
  onClose: () => void;
}) {
  const t = useTranslation();
  const client = useQueryClient();
  const [form] = Form.useForm<{ teamId: number }>();
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const detail = useQuery({
    queryKey: orderKey(orderId),
    queryFn: ({ signal }) => getWorkOrder(orderId, signal),
    refetchOnMount: "always",
  });
  const teams = useQuery({
    queryKey: [
      "teams",
      "order-options",
      { isActive: true, hasActiveMembers: true },
    ],
    queryFn: ({ signal }) => getActiveOrderTeams(signal),
    refetchOnMount: "always",
  });
  const eligible = teams.data?.filter((team) => team.isActive) ?? [];
  const change = useMutation({
    mutationFn: ({ teamId, version }: { teamId: number; version: number }) =>
      changeWorkOrderStatus(orderId, version, "ASSIGNED", { teamId }),
    onSuccess: async (updated) => {
      client.setQueryData(orderKey(orderId), updated);
      // The shared prefix covers detail/history, list and every cached map filter.
      await client.invalidateQueries({ queryKey: ordersKey });
      void message.success(t("İş emri ekibe atandı"));
      onClose();
    },
    onError: (error) => {
      form.resetFields();
      if (
        isAxiosError<{ details?: { code?: string }; message?: string }>(
          error,
        ) &&
        error.response?.status === 409 &&
        (error.response.data.details?.code === "WORK_ORDER_VERSION_CONFLICT" ||
          error.response.data.message ===
            "Kayıt siz düzenlerken değişti, sayfayı yenileyin")
      ) {
        setNeedsRefresh(true);
        void client.invalidateQueries({ queryKey: ["work-orders", "map"] });
      }
      // The team may have been deactivated or lost its last active member while this modal was open.
      void teams.refetch();
    },
  });
  const canSubmit =
    detail.data?.status === "OPEN" &&
    !detail.isFetching &&
    !detail.isError &&
    !teams.isFetching &&
    !teams.isError &&
    eligible.length > 0 &&
    !needsRefresh;

  async function refresh() {
    form.resetFields();
    const [orderResult, teamResult] = await Promise.all([
      detail.refetch(),
      teams.refetch(),
    ]);
    if (orderResult.isSuccess && teamResult.isSuccess) {
      change.reset();
      setNeedsRefresh(false);
    }
  }

  return (
    <Modal
      open
      title={t("İş emri ata")}
      okText={t("Ata")}
      cancelText={t("Vazgeç")}
      confirmLoading={change.isPending}
      okButtonProps={{ disabled: !canSubmit || change.isPending }}
      cancelButtonProps={{ disabled: change.isPending }}
      closable={!change.isPending}
      keyboard={!change.isPending}
      mask={{ closable: !change.isPending }}
      onCancel={() => {
        if (!change.isPending) onClose();
      }}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      {detail.isPending && <Spin aria-label={t("İş emri yükleniyor")} />}
      {detail.data && (
        <p>
          <strong>{detail.data.code}</strong> · {detail.data.title}
        </p>
      )}
      {(detail.isError || teams.isError || needsRefresh) && (
        <Alert
          showIcon
          type="error"
          title={
            needsRefresh
              ? t("Kayıt değişti. Güncel veriyi yüklemek için Yenile'ye bas.")
              : detail.isError
                ? apiErrorMessage(detail.error, t("İş emri yüklenemedi"))
                : apiErrorMessage(teams.error, t("Ekipler yüklenemedi"))
          }
          action={
            <Button
              disabled={
                change.isPending || detail.isFetching || teams.isFetching
              }
              onClick={() => void refresh()}
            >
              {t("Yenile")}
            </Button>
          }
        />
      )}
      {change.isError && !needsRefresh && (
        <Alert type="error" showIcon title={apiErrorMessage(change.error)} />
      )}
      {detail.data && detail.data.status !== "OPEN" && (
        <Alert
          type="warning"
          showIcon
          title={t("Bu iş emri artık atamaya uygun değil.")}
          description={t(statusLabels[detail.data.status])}
        />
      )}
      {teams.isSuccess && !teams.isFetching && eligible.length === 0 && (
        <Alert
          type="info"
          showIcon
          title={t("Atamaya uygun ekip bulunamadı")}
        />
      )}
      <Form
        form={form}
        layout="vertical"
        disabled={change.isPending}
        preserve={false}
        onFinish={({ teamId }) => {
          if (
            change.isPending ||
            !canSubmit ||
            !detail.data ||
            !eligible.some((team) => team.id === teamId)
          )
            return;
          change.mutate({ teamId, version: detail.data.version });
        }}
      >
        <Form.Item
          name="teamId"
          label={t("Ekip")}
          rules={[{ required: true, message: t("Atanacak ekibi seçin.") }]}
        >
          <Select
            showSearch
            optionFilterProp="label"
            loading={teams.isFetching}
            disabled={!canSubmit || change.isPending}
            placeholder={t("Atamaya uygun ekip seç")}
            notFoundContent={t("Atamaya uygun ekip bulunamadı")}
            options={eligible.map((team) => ({
              value: team.id,
              label: team.name,
            }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
