import { CompactTable } from "../responsive/compact-table";
import { DeleteOutlined, SaveOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Form,
  InputNumber,
  Select,
  Space,
  Spin,
  Tabs,
  Tree,
  message,
} from "antd";
import type { DataNode } from "antd/es/tree";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { inventoryApi } from "../api/inventory.api";
import { useSession } from "../auth/use-session";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { useTableModel, type TableState } from "../hooks/use-table-view";
import { useTranslation } from "../i18n/language";
import type { Material } from "./api";
import { inventoryKey, type TreeItem } from "./api";
import "./inventory.css";
import { useInventoryLabels } from "./labels";
import { useInventoryOptions } from "./options";
import { numberText, quantityError } from "./policy";
import {
  InventoryEmpty,
  InventoryError,
  QuantityField,
  StatusBadge,
} from "./ui";
function useDetailTable<
  T extends { code: string; quantity?: number; steps?: number; unit?: string },
>(rows: T[], label: string, withUnit = false) {
  const t = useTranslation();
  const { unitLabels } = useInventoryLabels();
  const [state, setState] = useState<TableState>({
    filters: {},
    page: 1,
    size: 10,
    search: "",
  });
  return useTableModel<T>(
    rows,
    [
      { key: "code", label, kind: "text", value: (r) => r.code },
      {
        key: "quantity",
        label: t("Miktar"),
        kind: "number",
        value: (r) => r.quantity,
      },
      { key: "steps", label: t("Adım"), kind: "number", value: (r) => r.steps },
      {
        key: "unit",
        label: t("Birim"),
        kind: "select",
        value: (r) => r.unit,
        options: withUnit
          ? Object.entries(unitLabels).map(([value, label]) => ({
              value,
              label,
            }))
          : undefined,
      },
    ],
    [],
    state,
    setState,
  );
}
export function MaterialDetail() {
  const t = useTranslation();
  const { unitLabels } = useInventoryLabels();
  const [notice, holder] = message.useMessage();
  const id = Number(useParams().id),
    admin = useSession().account.data?.role === "ADMIN",
    client = useQueryClient();
  const detail = useQuery({
    queryKey: [...inventoryKey, "material", id],
    queryFn: ({ signal }) => inventoryApi.material(id, signal),
  });
  const { materials } = useInventoryOptions({
    warehouses: false,
    materials: admin || !!detail.data?.substitutes.length,
  });
  const [quantity, setQuantity] = useState(1);
  const bom = useQuery({
    queryKey: [...inventoryKey, "bom", id, quantity],
    queryFn: ({ signal }) => inventoryApi.bom(id, quantity, signal),
    enabled:
      !!detail.data &&
      !quantityError(quantity, detail.data.unit) &&
      quantity <= 1000000,
  });
  const impact = useQuery({
    queryKey: [...inventoryKey, "impact", id],
    queryFn: ({ signal }) => inventoryApi.impact(id, signal),
  });
  const leaves = useDetailTable(
    bom.data?.leaves ?? [],
    t("Alt malzeme toplamı"),
    true,
  );
  const kits = useDetailTable(impact.data?.kits ?? [], t("Etkilenen kit"));
  const affected = useDetailTable(
    impact.data?.workOrders ?? [],
    t("Açık iş emri"),
  );
  const [form] = Form.useForm(),
    [subForm] = Form.useForm();
  const components = useMutation({
    mutationFn: (v: { items: Material["components"] }) =>
      inventoryApi.components(id, v),
    onSuccess: () => {
      notice.success(t("İşlem kaydedildi."));
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const subs = useMutation({
    mutationFn: (v: { ids: number[] }) => inventoryApi.substitutes(id, v),
    onSuccess: () => {
      notice.success(t("İşlem kaydedildi."));
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const map = new Map<number, TreeItem>(
    (detail.data?.tree ?? []).map((item) => [item.id, item]),
  );
  if (detail.data) map.set(id, detail.data);
  function node(mid: number, amount: number, path: number[] = []): DataNode {
    const m = map.get(mid);
    return {
      key: [...path, mid].join("-"),
      title:
        (m?.code ?? t("Malzeme")) +
        " · " +
        numberText(amount) +
        " " +
        unitLabels[m?.unit ?? "PIECE"],
      children: path.includes(mid)
        ? undefined
        : m?.components?.map((c) =>
            node(c.componentId, amount * c.quantity, [...path, mid]),
          ),
    };
  }
  if (detail.isPending) return <Spin />;
  const m = detail.data;
  return (
    <section className="inventory-page">
      {holder}
      <PageHeader
        title={m?.name ?? t("Malzeme")}
        back="smart"
        crumbs={[
          { label: t("Malzemeler"), to: "/inventory/materials" },
          { label: m?.code ?? t("Malzeme") },
        ]}
      />
      <InventoryError error={detail.error || materials.error} />
      {m && (
        <div className="inventory-card">
          <dl className="inventory-overview">
            <div>
              <dt>{t("Malzeme kodu")}</dt>
              <dd>{m.code}</dd>
            </div>
            <div>
              <dt>{t("Birim")}</dt>
              <dd>{unitLabels[m.unit]}</dd>
            </div>
            <div>
              <dt>{t("Yapı")}</dt>
              <dd>{m.isKit ? t("Kit") : t("Alt malzeme")}</dd>
            </div>
            <div>
              <dt>{t("Durum")}</dt>
              <dd>
                <StatusBadge active={m.active} />
              </dd>
            </div>
          </dl>
        </div>
      )}
      {m && (
        <Tabs
          items={[
            {
              key: "content",
              label: t("İçerik"),
              children: (
                <>
                  {m.isKit && <h3>{t("Set içeriği")}</h3>}
                  <InputNumber
                    aria-label={m.isKit ? t("Kit miktarı") : t("Miktar")}
                    max={1000000}
                    min={m.unit === "PIECE" ? 1 : 0.01}
                    precision={m.unit === "PIECE" ? 0 : 2}
                    value={quantity}
                    onChange={(v) => setQuantity(v ?? 1)}
                  />
                  <Tree
                    treeData={[node(id, quantity)]}
                    defaultExpandAll
                    key={detail.dataUpdatedAt}
                  />
                  <InventoryError error={bom.error} />
                  <CompactTable
                    rowKey="materialId"
                    dataSource={leaves.rows}
                    scroll={{ x: 520 }}
                    loading={bom.isFetching}
                    locale={{
                      emptyText: (
                        <InventoryEmpty
                          text={t("Gösterilecek ihtiyaç bulunamadı.")}
                        />
                      ),
                    }}
                    pagination={false}
                    columns={leaves.decorate([
                      {
                        key: "code",
                        title: t("Alt malzeme toplamı"),
                        dataIndex: "code",
                      },
                      {
                        key: "quantity",
                        title: t("Miktar"),
                        dataIndex: "quantity",
                        align: "right",
                        render: numberText,
                      },
                      {
                        key: "unit",
                        title: t("Birim"),
                        dataIndex: "unit",
                        render: (v) => unitLabels[v],
                      },
                    ])}
                  />
                  {admin && m.isKit && (
                    <>
                      <h3>{t("Kit içeriğini düzenle")}</h3>
                      <InventoryError error={components.error} />
                      <Form
                        form={form}
                        layout="vertical"
                        key={id}
                        initialValues={{ items: m.components }}
                        onFinish={(v) => components.mutate(v)}
                      >
                        <Form.List name="items">
                          {(fields, { add, remove }) => (
                            <Space orientation="vertical">
                              {fields.map((f) => (
                                <div className="inventory-form-row" key={f.key}>
                                  <Form.Item
                                    name={[f.name, "componentId"]}
                                    label={t("Bileşen")}
                                    rules={[
                                      {
                                        required: true,
                                        message: t("Bu alanı doldurun."),
                                      },
                                    ]}
                                  >
                                    <Select
                                      style={{ width: 240 }}
                                      placeholder={t("Bileşen")}
                                      options={materials.data
                                        ?.filter((a) => a.id !== id && a.active)
                                        .map((a) => ({
                                          value: a.id,
                                          label: a.code + " · " + a.name,
                                        }))}
                                    />
                                  </Form.Item>
                                  <QuantityField
                                    name={[f.name, "quantity"]}
                                    materialName={[
                                      "items",
                                      f.name,
                                      "componentId",
                                    ]}
                                    materials={materials.data}
                                  />
                                  <Button
                                    type="text"
                                    danger
                                    icon={<DeleteOutlined aria-hidden />}
                                    aria-label={t("Bileşeni kaldır")}
                                    onClick={() => remove(f.name)}
                                  />
                                </div>
                              ))}
                              <Button onClick={() => add({ quantity: 1 })}>
                                {t("Bileşen ekle")}
                              </Button>
                            </Space>
                          )}
                        </Form.List>
                        <div className="inventory-actions">
                          <Button
                            onClick={() =>
                              form.setFieldsValue({ items: m.components })
                            }
                          >
                            {t("Vazgeç")}
                          </Button>
                          <Button
                            type="primary"
                            htmlType="submit"
                            icon={<SaveOutlined aria-hidden />}
                            loading={components.isPending}
                          >
                            {t("İçeriği kaydet")}
                          </Button>
                        </div>
                      </Form>
                    </>
                  )}
                </>
              ),
            },
            {
              key: "substitutes",
              label: t("Muadiller"),
              children: (
                <>
                  <h3>{t("Alternatif malzemeler")}</h3>
                  <InventoryError error={subs.error} />
                  <Form
                    form={subForm}
                    initialValues={{
                      ids: m.substitutes.map((s) => s.substituteId),
                    }}
                    onFinish={(v) => subs.mutate(v)}
                  >
                    <Form.Item name="ids" label={t("Yönlü muadiller")}>
                      <Select
                        mode="multiple"
                        disabled={!admin || m.isKit}
                        options={materials.data
                          ?.filter(
                            (a) =>
                              a.id !== id &&
                              !a.isKit &&
                              a.unit === m.unit &&
                              a.active,
                          )
                          .map((a) => ({
                            value: a.id,
                            label: a.code + " · " + a.name,
                          }))}
                      />
                    </Form.Item>
                    {admin && !m.isKit && (
                      <div className="inventory-actions">
                        <Button
                          onClick={() =>
                            subForm.setFieldsValue({
                              ids: m.substitutes.map((s) => s.substituteId),
                            })
                          }
                        >
                          {t("Vazgeç")}
                        </Button>
                        <Button
                          type="primary"
                          htmlType="submit"
                          icon={<SaveOutlined aria-hidden />}
                          loading={subs.isPending}
                        >
                          {t("Muadilleri kaydet")}
                        </Button>
                      </div>
                    )}
                  </Form>
                </>
              ),
            },
            {
              key: "impact",
              label: t("Etki"),
              children: (
                <>
                  <h3>{t("Kullanıldığı yerler")}</h3>
                  <InventoryError error={impact.error} />
                  <CompactTable
                    rowKey="materialId"
                    loading={impact.isPending}
                    dataSource={kits.rows}
                    scroll={{ x: 520 }}
                    pagination={false}
                    columns={kits.decorate([
                      {
                        key: "code",
                        title: t("Etkilenen kit"),
                        render: (_, r) => (
                          <ReturnLink
                            className="inventory-link"
                            to={"/inventory/materials/" + r.materialId}
                          >
                            {r.code}
                          </ReturnLink>
                        ),
                      },
                      { key: "steps", title: t("Adım"), dataIndex: "steps" },
                    ])}
                  />
                  <p className="inventory-help">
                    {t("Toplam ihtiyaç:")}{" "}
                    <strong>
                      {numberText(impact.data?.totalQuantity)}{" "}
                      {unitLabels[m.unit]}
                    </strong>
                  </p>
                  <CompactTable
                    rowKey="workOrderId"
                    dataSource={affected.rows}
                    scroll={{ x: 520 }}
                    pagination={false}
                    columns={affected.decorate([
                      {
                        key: "code",
                        title: t("Açık iş emri"),
                        render: (_, r) => (
                          <ReturnLink
                            className="inventory-link"
                            to={"/work-orders/" + r.workOrderId}
                          >
                            {r.code}
                          </ReturnLink>
                        ),
                      },
                      {
                        key: "quantity",
                        title: t("Miktar"),
                        dataIndex: "quantity",
                        align: "right",
                        render: numberText,
                      },
                    ])}
                  />
                </>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}
