import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Form,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from "antd";
import { useSession } from "../auth/use-session";
import { http } from "../api/http";
import { get, inventoryKey, unitLabels } from "./api";
import { useInventoryOptions } from "./options";
import { InventoryError } from "./pages";
interface Planned {
  materialId: number;
  code: string;
  name: string;
  unit: string;
  quantity: number;
}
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
export function OrderMaterials({ id, status }: { id: number; status: string }) {
  const role = useSession().account.data?.role,
    write = !!role && role !== "VIEWER",
    openStatus = ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(status),
    client = useQueryClient();
  const [editing, setEditing] = useState(false),
    [consuming, setConsuming] = useState(false),
    [showSources, setShowSources] = useState(false);
  const [form] = Form.useForm(),
    [consumeForm] = Form.useForm(),
    options = useInventoryOptions();
  const plan = useQuery({
    queryKey: [...inventoryKey, "order", id],
    queryFn: ({ signal }) =>
      get<Planned[]>("/work-orders/" + id + "/materials", undefined, signal),
  });
  const sources = useQuery({
    queryKey: [...inventoryKey, "sources", id],
    queryFn: ({ signal }) =>
      get<{ needs: Need[] }>(
        "/work-orders/" + id + "/material-sources",
        undefined,
        signal,
      ),
    enabled: showSources,
  });
  const save = useMutation({
    mutationFn: (items: Planned[]) =>
      http.put("/work-orders/" + id + "/materials", { items }),
    onSuccess: async () => {
      setEditing(false);
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const consume = useMutation({
    mutationFn: (data: { materialId: number; quantity: number }) =>
      http.post("/work-orders/" + id + "/materials/consume", data),
    onSuccess: async () => {
      setConsuming(false);
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <Tabs
      items={[
        {
          key: "materials",
          label: "Malzemeler",
          children: (
            <>
              <InventoryError error={plan.error} />
              <Space>
                {write && openStatus && (
                  <Button
                    onClick={() => {
                      form.setFieldsValue({
                        items:
                          plan.data?.map((p) => ({
                            materialId: p.materialId,
                            quantity: p.quantity,
                          })) ?? [],
                      });
                      save.reset();
                      setEditing(true);
                    }}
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
                    Kullan
                  </Button>
                )}
                {openStatus && (
                  <Button onClick={() => setShowSources(true)}>Nereden?</Button>
                )}
              </Space>
              <Table<Planned>
                rowKey="materialId"
                loading={plan.isPending}
                dataSource={plan.data}
                pagination={false}
                columns={[
                  {
                    title: "Malzeme",
                    render: (_, r) => r.code + " · " + r.name,
                  },
                  { title: "Planlanan miktar", dataIndex: "quantity" },
                  {
                    title: "Birim",
                    dataIndex: "unit",
                    render: (v) => unitLabels[v],
                  },
                ]}
              />
              {showSources && (
                <>
                  <InventoryError error={sources.error} />
                  <Table<Need>
                    rowKey="materialId"
                    loading={sources.isPending}
                    dataSource={sources.data?.needs}
                    pagination={false}
                    columns={[
                      { title: "Malzeme", dataIndex: "code" },
                      { title: "İhtiyaç", dataIndex: "required" },
                      { title: "Araçta", dataIndex: "available" },
                      { title: "Eksik", dataIndex: "missing" },
                      {
                        title: "Önerilen kaynaklar",
                        render: (_, r) =>
                          r.missing === 0 ? (
                            <Tag color="green">Araç stoğu yeterli</Tag>
                          ) : r.sources.length ? (
                            <Space orientation="vertical">
                              {r.sources.map((s) => (
                                <span key={s.warehouseId + "-" + s.materialId}>
                                  {s.warehouseCode} · {s.materialCode} ·{" "}
                                  {s.hours} saat · {s.quantity}{" "}
                                  {unitLabels[r.unit]}{" "}
                                  {s.isSubstitute && (
                                    <Tag color="blue">Muadil</Tag>
                                  )}
                                </span>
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
                title="Malzeme planı"
                open={editing}
                onCancel={() => setEditing(false)}
                onOk={() => form.submit()}
                confirmLoading={save.isPending}
              >
                <InventoryError error={save.error} />
                <Form form={form} onFinish={(v) => save.mutate(v.items ?? [])}>
                  <Form.List name="items">
                    {(fields, { add, remove }) => (
                      <Space orientation="vertical">
                        {fields.map((f) => (
                          <Space key={f.key}>
                            <Form.Item
                              name={[f.name, "materialId"]}
                              rules={[{ required: true }]}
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
                            <Form.Item
                              name={[f.name, "quantity"]}
                              rules={[{ required: true }]}
                            >
                              <InputNumber min={0.01} precision={2} />
                            </Form.Item>
                            <Button onClick={() => remove(f.name)}>
                              Kaldır
                            </Button>
                          </Space>
                        ))}
                        <Button onClick={() => add({ quantity: 1 })}>
                          Malzeme ekle
                        </Button>
                      </Space>
                    )}
                  </Form.List>
                </Form>
              </Modal>
              <Modal
                title="Araçtan malzeme kullan"
                open={consuming}
                onCancel={() => setConsuming(false)}
                onOk={() => consumeForm.submit()}
                confirmLoading={consume.isPending}
              >
                <InventoryError error={consume.error} />
                <Form
                  form={consumeForm}
                  layout="vertical"
                  onFinish={(v) => consume.mutate(v)}
                >
                  <Form.Item
                    name="materialId"
                    label="Malzeme veya kit"
                    rules={[{ required: true }]}
                  >
                    <Select
                      showSearch
                      optionFilterProp="label"
                      options={options.materials.data
                        ?.filter((m) => m.active)
                        .map((m) => ({
                          value: m.id,
                          label: m.code + " · " + m.name,
                        }))}
                    />
                  </Form.Item>
                  <Form.Item
                    name="quantity"
                    label="Miktar"
                    rules={[{ required: true }]}
                  >
                    <InputNumber min={0.01} precision={2} />
                  </Form.Item>
                </Form>
              </Modal>
            </>
          ),
        },
      ]}
    />
  );
}
