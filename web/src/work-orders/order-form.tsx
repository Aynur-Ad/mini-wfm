import { OrderLocationFields } from "./order-location-fields";
import { apiErrorMessage } from "../api/http";
import { PriorityLabel } from "./order-ui";
import { faultCodeFields } from "./fault-codes";
import { FaultCodeFields } from "./fault-code-fields";
import { BackNavigation } from "../components/back-navigation";
import { dateTimeFormat, useTranslation } from "../i18n/language";
import { DatePicker, Form, Input, Modal, Select } from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { priorityOptions } from "./work-orders";
import type { WorkOrder, WorkOrderInput } from "./work-orders";

type Fields = Omit<WorkOrderInput, "dueAt"> & { dueAt: Dayjs };

export function OrderForm({
  order,
  pending,
  onSave,
  onClose,
}: {
  order?: WorkOrder;
  pending: boolean;
  onSave: (input: WorkOrderInput) => void | Promise<unknown>;
  onClose: () => void;
}) {
  const t = useTranslation();
  const [form] = Form.useForm<Fields>();
  return (
    <Modal
      open
      width={760}
      className="order-edit-modal"
      title={order ? t("İş emrini düzenle") : t("Yeni iş emri")}
      okText={order ? t("Kaydet") : t("Oluştur")}
      footer={(_, { OkBtn }) => (
        <>
          <BackNavigation onBack={onClose} disabled={pending} />
          <OkBtn />
        </>
      )}
      confirmLoading={pending}
      cancelButtonProps={{ disabled: pending }}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onOk={() => form.submit()}
    >
      <Form<Fields>
        form={form}
        layout="vertical"
        disabled={pending}
        initialValues={
          order
            ? {
                ...order,
                dueAt: dayjs(order.dueAt),
                faultCodeVersion:
                  order.faultCodeVersion ??
                  (faultCodeFields.some((field) => order[field.key])
                    ? "legacy-v1"
                    : "edas-v2"),
              }
            : { priority: "MEDIUM", faultCodeVersion: "edas-v2" }
        }
        onFinish={async ({
          title,
          description,
          priority,
          dueAt,
          reasonCode,
          causeCode,
          rootCauseCode,
          resolutionCode,
          faultCodeVersion,
          location,
          address,
        }) => {
          try {
            await onSave({
              faultCodeVersion,
              location: location ?? null,
              address: address?.trim() || null,
              title: title.trim(),
              description: description?.trim() || null,
              priority,
              dueAt: dueAt.toISOString(),
              reasonCode: reasonCode ?? null,
              causeCode: causeCode ?? null,
              rootCauseCode: rootCauseCode ?? null,
              resolutionCode: resolutionCode ?? null,
            });
          } catch (error) {
            if (
              apiErrorMessage(error, "").includes(
                "Konum Türkiye sınırları dışında",
              )
            )
              form.setFields([
                {
                  name: "location",
                  errors: [t("Konum Türkiye sınırları dışında")],
                },
              ]);
          }
        }}
      >
        <Form.Item
          name="title"
          label={t("Başlık")}
          rules={[
            {
              required: true,
              whitespace: true,
              message: t("İş emri başlığını girin."),
            },
            { max: 200 },
          ]}
        >
          <Input maxLength={200} />
        </Form.Item>
        <Form.Item name="description" label={t("Açıklama")}>
          <Input.TextArea rows={3} />
        </Form.Item>
        <div className="order-form-grid">
          <Form.Item
            name="priority"
            label={t("Öncelik")}
            rules={[{ required: true }]}
          >
            <Select
              optionFilterProp="searchLabel"
              options={priorityOptions(t).map((option) => ({
                ...option,
                searchLabel: option.label,
                label: <PriorityLabel priority={option.value} />,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="dueAt"
            label={t("Bitiş zamanı")}
            rules={[
              { required: true, message: t("Planlanan bitiş zamanını seçin.") },
              {
                validator: (_, value: Dayjs | undefined) =>
                  !value ||
                  (order && value.valueOf() === dayjs(order.dueAt).valueOf()) ||
                  value.isAfter(dayjs())
                    ? Promise.resolve()
                    : Promise.reject(
                        new Error(t("Bitiş zamanı gelecekte olmalı.")),
                      ),
              },
            ]}
          >
            <DatePicker
              showTime
              format={dateTimeFormat()}
              style={{ width: "100%" }}
            />
          </Form.Item>
        </div>
        <OrderLocationFields disabled={pending} />
        <FaultCodeFields disabled={pending} />
      </Form>
    </Modal>
  );
}
