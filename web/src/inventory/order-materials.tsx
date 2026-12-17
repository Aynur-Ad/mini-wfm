import "./inventory.css";
import { QuantityField, Truncate, Refresh, InventoryEmpty } from "./ui";
import { numberText } from "./policy";
import {
  EditOutlined,
  SearchOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { ReturnLink } from "../components/return-link";
import { isAxiosError } from "axios";
import { useTranslation } from "../i18n/language";
import { useMaterialPlan } from "../hooks/use-material-plan";
import type { MaterialPlan, Planned } from "../api/material-plan.api";
import type { Stock } from "./api";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Form,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  message,
} from "antd";
import { useSession } from "../auth/use-session";
import { http } from "../api/http";
import { all, get, inventoryKey, unitLabels } from "./api";
import { useInventoryOptions } from "./options";
import { InventoryError } from "./pages";
interface Source {
  warehouseId: number;
  warehouseCode: string;
  materialId: number;
  materialCode: string;
  quantity: number;
  hours: number;
  isSubstitute: boolean;
}
interface Need {
  materialId: number;
  code: string;
  unit: string;
  required: number;
  available: number;
  missing: number;
  sources: Source[];
}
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
  const vehicleStock = useQuery({
    queryKey: [...inventoryKey, "consume-stock", vehicle?.id],
    queryFn: () =>
      all<Stock>("/warehouses/" + vehicle!.id + "/stock", { hideZero: true }),
    enabled: consuming && !!vehicle,
  });
  const selectedId = Form.useWatch("materialId", consumeForm);
  const selected = options.materials.data?.find((m) => m.id === selectedId);
  const available =
    selected && !selected.isKit && vehicleStock.isSuccess
      ? (vehicleStock.data.find((s) => s.materialId === selectedId)?.quantity ??
        0)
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
    queryFn: ({ signal }) =>
      get<{ needs: Need[] }>(
        "/work-orders/" + id + "/material-sources",
        undefined,
        signal,
      ),
    enabled: showSources && canFind,
  });
  const consume = useMutation({
    mutationFn: (data: { materialId: number; quantity: number }) =>
      http.post("/work-orders/" + id + "/materials/consume", data),
    onSuccess: async () => {
      setConsuming(false);
      notice.success("İşlem kaydedildi.");
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <section className="inventory-section">
      {holder}
      <Tabs
        items={[
          {
            key: "materials",
            label: "Malzemeler",
            children: (
              <>
                <InventoryError error={plan.error} />
                <p className="inventory-help">
                  Planlama stok düşürmez. Kullanım, ekibin aktif araç deposundan
                  işlenir.
                </p>
                {openStatus && !teamId && (
                  <p className="inventory-help">
                    {t(
                      "Kaynakları bulmak için önce iş emrine bir ekip atayın.",
                    )}
                  </p>
                )}
                <div className="inventory-toolbar">
                  {write && openStatus && (
                    <Button
                      icon={<EditOutlined aria-hidden />}
                      disabled={!plan.isSuccess}
                      onClick={() => plan.data && edit(plan.data)}
                    >
                      Planı düzenle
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
                      Malzeme kullan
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
                      {showSources ? "Kaynakları kapat" : "Kaynakları bul"}
                    </Button>
                  )}
                  <Refresh
                    label="Malzeme planını yenile"
                    loading={plan.isFetching || sources.isFetching}
                    onClick={() =>
                      void client.invalidateQueries({ queryKey: inventoryKey })
                    }
                  />
                </div>
                <Table<Planned>
                  scroll={{ x: 450 }}
                  locale={{
                    emptyText: (
                      <InventoryEmpty text="Henüz malzeme planı oluşturulmadı." />
                    ),
                  }}
                  rowKey="materialId"
                  loading={plan.isPending}
                  dataSource={plan.data?.items}
                  pagination={false}
                  columns={[
                    {
                      title: "Malzeme",
                      render: (_, r) => (
                        <ReturnLink to={"/inventory/materials/" + r.materialId}>
                          <Truncate text={r.code + " · " + r.name} />
                        </ReturnLink>
                      ),
                    },
                    {
                      title: "Planlanan miktar",
                      dataIndex: "quantity",
                      align: "right",
                      render: numberText,
                    },
                    {
                      title: "Birim",
                      dataIndex: "unit",
                      render: (v) => unitLabels[v],
                    },
                  ]}
                />
                {showSources && canFind && (
                  <>
                    <InventoryError error={sources.error} />
                    <Table<Need>
                      scroll={{ x: 700 }}
                      locale={{
                        emptyText: (
                          <InventoryEmpty text="Gösterilecek ihtiyaç bulunamadı." />
                        ),
                      }}
                      rowKey="materialId"
                      loading={sources.isPending}
                      dataSource={sources.data?.needs}
                      pagination={false}
                      columns={[
                        { title: "Malzeme", dataIndex: "code" },
                        {
                          title: "İhtiyaç",
                          dataIndex: "required",
                          align: "right",
                          render: numberText,
                        },
                        {
                          title: "Araçta",
                          dataIndex: "available",
                          align: "right",
                          render: numberText,
                        },
                        {
                          title: "Eksik",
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
                          title: "Önerilen kaynaklar",
                          render: (_, r) =>
                            r.missing === 0 ? (
                              <Tag color="green">Araç stoğu yeterli</Tag>
                            ) : r.sources.length ? (
                              <Space orientation="vertical">
                                {r.sources.map((s) => (
                                  <div
                                    className="inventory-source"
                                    key={s.warehouseId + "-" + s.materialId}
                                  >
                                    <ReturnLink
                                      to={
                                        "/inventory/warehouses/" + s.warehouseId
                                      }
                                    >
                                      {s.warehouseCode}
                                    </ReturnLink>{" "}
                                    · {s.materialCode} · {numberText(s.hours)}{" "}
                                    saat · {numberText(s.quantity)}{" "}
                                    {unitLabels[r.unit]}{" "}
                                    {s.isSubstitute && (
                                      <Tag color="blue">Muadil</Tag>
                                    )}
                                  </div>
                                ))}
                              </Space>
                            ) : (
                              <Alert
                                type="info"
                                title="Eksik miktarı karşılayan kaynak bulunamadı"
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
                  okText="Kaydet"
                  cancelText="Vazgeç"
                  okButtonProps={{
                    disabled:
                      conflict ||
                      !openStatus ||
                      options.materials.isPending ||
                      !!options.materials.error,
                  }}
                  title="Malzeme planı"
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
                  <InventoryError
                    error={save.error || options.materials.error}
                  />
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
                            notice.success("İşlem kaydedildi.");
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
                                label="Malzeme veya kit"
                                rules={[
                                  {
                                    required: true,
                                    message: "Bu alanı doldurun.",
                                  },
                                ]}
                              >
                                <Select
                                  placeholder="Malzeme veya kit"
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
                                aria-label="Malzemeyi kaldır"
                                onClick={() => remove(f.name)}
                              />
                            </div>
                          ))}
                          <Button
                            type="dashed"
                            icon={<PlusOutlined aria-hidden />}
                            onClick={() => add({ quantity: 1 })}
                          >
                            Malzeme ekle
                          </Button>
                        </Space>
                      )}
                    </Form.List>
                  </Form>
                </Modal>
                <Modal
                  className="inventory-modal"
                  width={560}
                  okText="Kullanımı kaydet"
                  cancelText="Vazgeç"
                  okButtonProps={{
                    disabled:
                      !vehicle ||
                      !vehicleStock.isSuccess ||
                      options.materials.isPending ||
                      !!options.materials.error ||
                      !["ASSIGNED", "IN_PROGRESS"].includes(status),
                  }}
                  title="Araçtan malzeme kullan"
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
                      title="Ekibin aktif araç deposu bulunamadı."
                    />
                  )}
                  {vehicle && (
                    <p className="inventory-help">
                      Araç deposu:{" "}
                      <strong>
                        {vehicle.code} · {vehicle.name}
                      </strong>
                    </p>
                  )}
                  {available !== undefined && (
                    <p className="inventory-help">
                      Mevcut stok:{" "}
                      <strong>
                        {numberText(available)}{" "}
                        {unitLabels[selected?.unit ?? ""]}
                      </strong>
                    </p>
                  )}
                  {selected?.isKit && (
                    <Alert
                      showIcon
                      type="info"
                      title="Kit bileşenlerinin aktifliği ve yeterli stoğu kayıt sırasında birlikte doğrulanır."
                    />
                  )}
                  <Form
                    form={consumeForm}
                    layout="vertical"
                    onFinish={(v) => consume.mutate(v)}
                  >
                    <Form.Item
                      name="materialId"
                      label="Malzeme veya kit"
                      rules={[
                        { required: true, message: "Bu alanı doldurun." },
                      ]}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        options={options.materials.data
                          ?.filter(
                            (m) =>
                              m.active &&
                              (m.isKit ||
                                vehicleStock.data?.some(
                                  (s) =>
                                    s.materialId === m.id && s.quantity > 0,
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
                  </Form>
                </Modal>
              </>
            ),
          },
        ]}
      />
    </section>
  );
}
