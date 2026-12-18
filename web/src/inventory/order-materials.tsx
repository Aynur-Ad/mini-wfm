import { CompactTable } from "../responsive/compact-table";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Form, Modal, Select, Space, Tag, message } from "antd";
import { isAxiosError } from "axios";
import { useState } from "react";
import type { Need } from "../api/inventory.api";
import { inventoryApi } from "../api/inventory.api";
import type { MaterialPlan, Planned } from "../api/material-plan.api";
import { useSession } from "../auth/use-session";
import { ReturnLink } from "../components/return-link";
import { useMaterialPlan } from "../hooks/use-material-plan";
import { useTranslation } from "../i18n/language";
import { inventoryKey } from "./api";
import "./inventory.css";
import { useInventoryLabels } from "./labels";
import { useInventoryOptions } from "./options";
import { numberText } from "./policy";
import { stockQuantity, useStockBalance } from "./stock-balance";
import { StockPreview } from "./stock-preview";
import {
  InventoryEmpty,
  InventoryError,
  QuantityField,
  Refresh,
  Truncate,
} from "./ui";
export function OrderMaterials({
  id,
  status,
  teamId,
}: {
  id: number;
  status: string;
  teamId: number | null;
}) {
  const t = useTranslation();
  const { unitLabels } = useInventoryLabels();

  const [editVersion, setEditVersion] = useState<number>();
  const { plan, save } = useMaterialPlan(id);
  const conflict =
    isAxiosError(save.error) && save.error.response?.status === 409;
  const role = useSession().account.data?.role,
    write = !!role && role !== "VIEWER",
    openStatus = ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(status),
    client = useQueryClient();
  const [consuming, setConsuming] = useState(false),
    [showSources, setShowSources] = useState(false);
  const [form] = Form.useForm(),
    [consumeForm] = Form.useForm(),
    options = useInventoryOptions();
  const [notice, holder] = message.useMessage();
  const canFind =
    !!teamId &&
    ["ASSIGNED", "IN_PROGRESS"].includes(status) &&
    !!plan.data?.items.length;
  function edit(snapshot: MaterialPlan) {
    form.setFieldsValue({
      items: snapshot.items.map(({ materialId, quantity }) => ({
        materialId,
        quantity,
      })),
    });
    setEditVersion(snapshot.version);
    save.reset();
  }
  const vehicle = options.warehouses.data?.find(
    (w) => w.active && w.type === "VEHICLE" && w.teamId === teamId,
  );
  const vehicleStock = useStockBalance(vehicle?.id, consuming);
  const consumed = Form.useWatch("quantity", consumeForm);
  const selectedId = Form.useWatch("materialId", consumeForm);
  const selected = options.materials.data?.find((m) => m.id === selectedId);
  const available =
    selected && !selected.isKit && vehicleStock.isSuccess
      ? stockQuantity(vehicleStock.data, selectedId)
      : undefined;
  const sources = useQuery({
    queryKey: [
      ...inventoryKey,
      "sources",
      id,
      status,
      teamId,
      plan.data?.version,
    ],
    queryFn: ({ signal }) => inventoryApi.sources(id, signal),
    enabled: showSources && canFind,
  });
  const consume = useMutation({
    mutationFn: (data: { materialId: number; quantity: number }) =>
      inventoryApi.consume(id, data),
    onSuccess: async () => {
      setConsuming(false);
      notice.success(t("İşlem kaydedildi."));
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <section className="inventory-section">
      {holder}
      <InventoryError error={plan.error} />
      <p className="inventory-help">
        {t(
          "Planlama stok düşürmez. Kullanım, ekibin aktif araç deposundan işlenir.",
        )}
      </p>
      {openStatus && !teamId && (
        <p className="inventory-help">
          {t("Kaynakları bulmak için önce iş emrine bir ekip atayın.")}
        </p>
      )}
      <div className="inventory-toolbar">
        {write && openStatus && (
          <Button
            icon={<EditOutlined aria-hidden />}
            disabled={!plan.isSuccess}
            onClick={() => plan.data && edit(plan.data)}
          >
            {t("Planı düzenle")}
          </Button>
        )}
        {write && ["ASSIGNED", "IN_PROGRESS"].includes(status) && (
          <Button
            onClick={() => {
              consumeForm.resetFields();
              consume.reset();
              setConsuming(true);
            }}
          >
            {t("Malzeme kullan")}
          </Button>
        )}
        {openStatus && (
          <Button
            icon={<SearchOutlined aria-hidden />}
            disabled={!canFind}
            onClick={() => {
              setShowSources((v) => !v);
            }}
          >
            {" "}
            {showSources
              ? t("Kaynakları kapat")
              : t("Eksik malzemeleri nereden alabilirim?")}
          </Button>
        )}
        <Refresh
          label={t("Malzeme planını yenile")}
          loading={plan.isFetching || sources.isFetching}
          onClick={() =>
            void client.invalidateQueries({ queryKey: inventoryKey })
          }
        />
      </div>
      <CompactTable<Planned>
        embedded
        scroll={{ x: 450 }}
        locale={{
          emptyText: (
            <InventoryEmpty text={t("Henüz malzeme planı oluşturulmadı.")} />
          ),
        }}
        rowKey="materialId"
        loading={plan.isPending}
        dataSource={plan.data?.items}
        pagination={false}
        columns={[
          {
            title: t("Malzeme"),
            render: (_, r) => (
              <ReturnLink to={"/inventory/materials/" + r.materialId}>
                <Truncate text={r.code + " · " + r.name} />
              </ReturnLink>
            ),
          },
          {
            title: t("Planlanan miktar"),
            dataIndex: "quantity",
            align: "right",
            render: numberText,
          },
          {
            title: t("Birim"),
            dataIndex: "unit",
            render: (v) => unitLabels[v],
          },
        ]}
      />
      {showSources && canFind && (
        <>
          <InventoryError error={sources.error} />
          <CompactTable<Need>
            embedded
            scroll={{ x: 700 }}
            locale={{
              emptyText: (
                <InventoryEmpty text={t("Gösterilecek ihtiyaç bulunamadı.")} />
              ),
            }}
            rowKey="materialId"
            loading={sources.isPending}
            dataSource={sources.data?.needs}
            pagination={false}
            columns={[
              { title: t("Malzeme"), dataIndex: "code" },
              {
                title: t("İhtiyaç"),
                dataIndex: "required",
                align: "right",
                render: numberText,
              },
              {
                title: t("Araçta"),
                dataIndex: "available",
                align: "right",
                render: numberText,
              },
              {
                title: t("Eksik"),
                dataIndex: "missing",
                render: (_, r) => (
                  <span
                    className={
                      "inventory-badge " +
                      (r.missing > 0
                        ? "inventory-badge--danger"
                        : "inventory-badge--success")
                    }
                  >
                    {numberText(r.missing)} {unitLabels[r.unit]}
                  </span>
                ),
              },
              {
                title: t("Önerilen kaynaklar"),
                render: (_, r) =>
                  r.missing === 0 ? (
                    <Tag color="green">{t("Araç stoğu yeterli")}</Tag>
                  ) : r.sources.length ? (
                    <Space orientation="vertical">
                      {r.sources.map((s) => (
                        <div
                          className="inventory-source"
                          key={s.warehouseId + "-" + s.materialId}
                        >
                          <ReturnLink
                            to={"/inventory/warehouses/" + s.warehouseId}
                          >
                            {s.warehouseCode}
                          </ReturnLink>{" "}
                          · {s.materialCode} · {numberText(s.hours)}{" "}
                          {t("saat ·")} {numberText(s.quantity)}{" "}
                          {unitLabels[r.unit]}{" "}
                          {s.isSubstitute && (
                            <Tag color="blue">{t("Muadil")}</Tag>
                          )}
                        </div>
                      ))}
                    </Space>
                  ) : (
                    <Alert
                      type="info"
                      title={t("Eksik miktarı karşılayan kaynak bulunamadı")}
                    />
                  ),
              },
            ]}
          />
        </>
      )}
      <Modal
        className="inventory-modal"
        width={700}
        okText={t("Kaydet")}
        cancelText={t("Vazgeç")}
        okButtonProps={{
          disabled:
            conflict ||
            !openStatus ||
            options.materials.isPending ||
            !!options.materials.error,
        }}
        title={t("Malzeme planı")}
        open={editVersion !== undefined}
        onCancel={() => {
          if (!save.isPending) setEditVersion(undefined);
        }}
        mask={{ closable: !save.isPending }}
        closable={!save.isPending}
        cancelButtonProps={{ disabled: save.isPending }}
        onOk={() => form.submit()}
        confirmLoading={save.isPending}
      >
        <InventoryError error={save.error || options.materials.error} />
        {conflict && (
          <Alert
            showIcon
            type="warning"
            title={t(
              "Güncel planı yüklemek kaydedilmemiş değişikliklerinizi siler.",
            )}
            action={
              <Button
                loading={plan.isFetching}
                onClick={async () => {
                  const result = await plan.refetch();
                  if (result.isSuccess) edit(result.data);
                }}
              >
                {t("Güncel planı yükle")}
              </Button>
            }
          />
        )}
        <Form
          form={form}
          layout="vertical"
          onFinish={(v) => {
            if (
              editVersion === undefined ||
              conflict ||
              save.isPending ||
              !openStatus
            )
              return;
            save.mutate(
              { items: v.items ?? [], version: editVersion },
              {
                onSuccess: () => {
                  setEditVersion(undefined);
                  notice.success(t("İşlem kaydedildi."));
                },
              },
            );
          }}
        >
          <Form.List name="items">
            {(fields, { add, remove }) => (
              <Space orientation="vertical">
                {fields.map((f) => (
                  <div className="inventory-form-row" key={f.key}>
                    <Form.Item
                      name={[f.name, "materialId"]}
                      label={t("Malzeme veya kit")}
                      rules={[
                        {
                          required: true,
                          message: t("Bu alanı doldurun."),
                        },
                      ]}
                    >
                      <Select
                        placeholder={t("Malzeme veya kit")}
                        style={{ width: 230 }}
                        options={options.materials.data
                          ?.filter((m) => m.active)
                          .map((m) => ({
                            value: m.id,
                            label: m.code + " · " + m.name,
                          }))}
                      />
                    </Form.Item>
                    <QuantityField
                      name={[f.name, "quantity"]}
                      materialName={["items", f.name, "materialId"]}
                      materials={options.materials.data}
                    />
                    <Button
                      type="text"
                      danger
                      icon={<DeleteOutlined aria-hidden />}
                      aria-label={t("Malzemeyi kaldır")}
                      onClick={() => remove(f.name)}
                    />
                  </div>
                ))}
                <Button
                  type="dashed"
                  icon={<PlusOutlined aria-hidden />}
                  onClick={() => add({ quantity: 1 })}
                >
                  {t("Malzeme ekle")}
                </Button>
              </Space>
            )}
          </Form.List>
        </Form>
      </Modal>
      <Modal
        className="inventory-modal"
        width={560}
        okText={t("Kullanımı kaydet")}
        cancelText={t("Vazgeç")}
        okButtonProps={{
          disabled:
            !vehicle ||
            !vehicleStock.isSuccess ||
            options.materials.isPending ||
            !!options.materials.error ||
            !["ASSIGNED", "IN_PROGRESS"].includes(status),
        }}
        title={t("Araçtan malzeme kullan")}
        open={consuming}
        onCancel={() => {
          if (!consume.isPending) setConsuming(false);
        }}
        mask={{ closable: !consume.isPending }}
        closable={!consume.isPending}
        cancelButtonProps={{ disabled: consume.isPending }}
        onOk={() => consumeForm.submit()}
        confirmLoading={consume.isPending}
      >
        <InventoryError
          error={
            consume.error ||
            vehicleStock.error ||
            options.materials.error ||
            options.warehouses.error
          }
        />
        {options.warehouses.isSuccess && !vehicle && (
          <Alert
            showIcon
            type="warning"
            title={t("Ekibin aktif araç deposu bulunamadı.")}
          />
        )}
        {vehicle && (
          <p className="inventory-help">
            {t("Araç deposu:")}{" "}
            <strong>
              {vehicle.code} · {vehicle.name}
            </strong>
          </p>
        )}
        {selected?.isKit && (
          <Alert
            showIcon
            type="info"
            title={t(
              "Kit bileşenlerinin aktifliği ve yeterli stoğu kayıt sırasında birlikte doğrulanır.",
            )}
          />
        )}
        <Form
          form={consumeForm}
          layout="vertical"
          onFinish={(v) => consume.mutate(v)}
        >
          <Form.Item
            name="materialId"
            label={t("Malzeme veya kit")}
            rules={[{ required: true, message: t("Bu alanı doldurun.") }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              onChange={() => consumeForm.setFieldValue("quantity", undefined)}
              options={options.materials.data
                ?.filter(
                  (m) =>
                    m.active &&
                    (m.isKit ||
                      vehicleStock.data?.some(
                        (s) => s.materialId === m.id && s.quantity > 0,
                      )),
                )
                .map((m) => ({
                  value: m.id,
                  label: m.code + " · " + m.name,
                }))}
            />
          </Form.Item>
          <QuantityField
            materials={options.materials.data}
            available={available}
          />
          <StockPreview
            current={available}
            quantity={consumed}
            unit={selected?.unit}
            operation="out"
          />
        </Form>
      </Modal>
    </section>
  );
}
