import { useInventoryOptions } from "./options";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tree,
  Popconfirm,
  Spin,
} from "antd";
import type { DataNode } from "antd/es/tree";
import dayjs from "dayjs";
import { http, apiErrorMessage } from "../api/http";
import { useSession } from "../auth/use-session";
import { PageHeader } from "../components/page-header";
import {
  get,
  all,
  inventoryKey,
  unitLabels,
  typeLabels,
  movementFilters,
} from "./api";
import type { Page, Warehouse, Material, Stock, Movement } from "./api";

export function InventoryError({ error }: { error: unknown }) {
  return error ? (
    <Alert showIcon type="error" title={apiErrorMessage(error)} />
  ) : null;
}
export function InventoryList({ kind }: { kind: "warehouses" | "materials" }) {
  const { account } = useSession(),
    admin = account.data?.role === "ADMIN";
  const [params, setParams] = useSearchParams(),
    page = Number(params.get("page")) || 1,
    search = params.get("search") ?? "";
  const query = useQuery({
    queryKey: [...inventoryKey, kind, page, search],
    queryFn: ({ signal }) =>
      get<Page<Warehouse | Material>>("/" + kind, { page, search }, signal),
  });
  const [editing, setEditing] = useState<
    Warehouse | Material | null | undefined
  >();
  const [form] = Form.useForm();
  const client = useQueryClient();
  const teams = useQuery({
    queryKey: ["inventory-teams"],
    queryFn: () =>
      all<{ id: number; name: string }>("/teams", { isActive: true }),
    enabled: kind === "warehouses",
  });
  const save = useMutation({
    mutationFn: async (v: Record<string, unknown>) =>
      editing
        ? http.put("/" + kind + "/" + editing.id, v)
        : http.post("/" + kind, v),
    onSuccess: async () => {
      setEditing(undefined);
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => http.delete("/" + kind + "/" + id),
    onSuccess: () => client.invalidateQueries({ queryKey: inventoryKey }),
  });
  return (
    <section>
      <PageHeader
        title={kind === "warehouses" ? "Depolar" : "Malzemeler"}
        back="smart"
        crumbs={[
          { label: "Envanter" },
          { label: kind === "warehouses" ? "Depolar" : "Malzemeler" },
        ]}
        actions={
          admin && (
            <Button
              type="primary"
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({
                  active: true,
                  isKit: false,
                  type: "CENTRAL",
                  unit: "PIECE",
                });
                save.reset();
                setEditing(null);
              }}
            >
              Yeni kayıt
            </Button>
          )
        }
      />
      <InventoryError error={query.error || remove.error} />
      <Input.Search
        aria-label="Ara"
        placeholder="Kod veya ad ara"
        defaultValue={search}
        onSearch={(v) => setParams({ search: v })}
        style={{ maxWidth: 400, marginBottom: 16 }}
      />
      <Table<Warehouse | Material>
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data?.data}
        pagination={{
          current: page,
          total: query.data?.total,
          pageSize: 10,
          onChange: (n) => setParams({ search, page: String(n) }),
        }}
        columns={[
          {
            title: "Kod",
            render: (_, r) => (
              <Link to={"/inventory/" + kind + "/" + r.id}>{r.code}</Link>
            ),
          },
          { title: "Ad", dataIndex: "name" },
          {
            title: "Tür / Birim",
            render: (_, r) =>
              "type" in r
                ? typeLabels[r.type]
                : unitLabels[r.unit] + (r.isKit ? " · Kit" : ""),
          },
          {
            title: "Durum",
            render: (_, r) => (
              <Tag color={r.active ? "green" : "default"}>
                {r.active ? "Aktif" : "Pasif"}
              </Tag>
            ),
          },
          ...(admin
            ? [
                {
                  title: "İşlem",
                  render: (_: unknown, r: Warehouse | Material) => (
                    <Space>
                      <Button
                        onClick={() => {
                          form.setFieldsValue(r);
                          save.reset();
                          setEditing(r);
                        }}
                      >
                        Düzenle
                      </Button>
                      <Popconfirm
                        title="Kayıt silinsin mi?"
                        onConfirm={() => remove.mutateAsync(r.id)}
                      >
                        <Button danger>Sil</Button>
                      </Popconfirm>
                    </Space>
                  ),
                },
              ]
            : []),
        ]}
      />
      <Modal
        title="Envanter kaydı"
        open={editing !== undefined}
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        confirmLoading={save.isPending}
        destroyOnHidden
      >
        <InventoryError error={save.error} />
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
          <Form.Item
            name="code"
            label="Kod"
            rules={[{ required: true, whitespace: true, max: 40 }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="name"
            label="Ad"
            rules={[{ required: true, whitespace: true, max: 160 }]}
          >
            <Input />
          </Form.Item>
          {kind === "warehouses" ? (
            <>
              <Form.Item name="type" label="Tür" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(typeLabels).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
              <Form.Item noStyle shouldUpdate={(a, b) => a.type !== b.type}>
                {({ getFieldValue }) =>
                  getFieldValue("type") === "VEHICLE" ? (
                    <Form.Item
                      name="teamId"
                      label="Ekip"
                      rules={[{ required: true }]}
                      preserve={false}
                    >
                      <Select
                        options={teams.data?.map((t) => ({
                          value: t.id,
                          label: t.name,
                        }))}
                      />
                    </Form.Item>
                  ) : (
                    <Space>
                      <Form.Item
                        name={["location", "lat"]}
                        label="Enlem"
                        rules={[{ required: true }]}
                        preserve={false}
                      >
                        <InputNumber min={-90} max={90} />
                      </Form.Item>
                      <Form.Item
                        name={["location", "lng"]}
                        label="Boylam"
                        rules={[{ required: true }]}
                        preserve={false}
                      >
                        <InputNumber min={-180} max={180} />
                      </Form.Item>
                    </Space>
                  )
                }
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item name="unit" label="Birim" rules={[{ required: true }]}>
                <Select
                  disabled={!!editing}
                  options={Object.entries(unitLabels).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
              <Form.Item name="isKit" valuePropName="checked">
                <Checkbox disabled={!!editing}>Kit</Checkbox>
              </Form.Item>
            </>
          )}
          <Form.Item name="active" valuePropName="checked">
            <Checkbox>Aktif</Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
export function WarehouseDetail() {
  const id = Number(useParams().id),
    { account } = useSession(),
    write = !!account.data && account.data.role !== "VIEWER",
    admin = account.data?.role === "ADMIN";
  const { warehouses, materials } = useInventoryOptions();
  const [search, setSearch] = useState(""),
    [hideZero, setHideZero] = useState(false),
    [page, setPage] = useState(1),
    [operation, setOperation] = useState<string>();
  const [form] = Form.useForm(),
    [linksForm] = Form.useForm(),
    client = useQueryClient();
  const detail = useQuery({
    queryKey: [...inventoryKey, "warehouse", id],
    queryFn: ({ signal }) =>
      get<Warehouse>("/warehouses/" + id, undefined, signal),
  });
  const stock = useQuery({
    queryKey: [...inventoryKey, "stock", id, page, search, hideZero],
    queryFn: ({ signal }) =>
      get<Page<Stock>>(
        "/warehouses/" + id + "/stock",
        { page, search, hideZero },
        signal,
      ),
  });
  const move = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      http.post(
        "/stock/" + operation,
        operation === "transfer"
          ? { ...v, fromWarehouseId: id }
          : { ...v, warehouseId: id },
      ),
    onSuccess: async () => {
      setOperation(undefined);
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const links = useMutation({
    mutationFn: (v: { items: Warehouse["links"] }) =>
      http.put("/warehouses/" + id + "/links", v),
    onSuccess: () => client.invalidateQueries({ queryKey: inventoryKey }),
  });
  return (
    <section>
      <PageHeader
        title={detail.data?.name ?? "Depo"}
        back="smart"
        crumbs={[
          { label: "Depolar", to: "/inventory/warehouses" },
          { label: detail.data?.code ?? "Depo" },
        ]}
      />
      <InventoryError error={detail.error || stock.error} />
      <Space wrap>
        <Input.Search
          placeholder="Stokta ara"
          onSearch={(v) => {
            setPage(1);
            setSearch(v);
          }}
        />
        <Checkbox
          checked={hideZero}
          onChange={(e) => {
            setHideZero(e.target.checked);
            setPage(1);
          }}
        >
          Sıfır stokları gizle
        </Checkbox>
        {write &&
          ["in", "out", "transfer"].map((k, i) => (
            <Button
              key={k}
              onClick={() => {
                form.resetFields();
                move.reset();
                setOperation(k);
              }}
            >
              {["Giriş", "Çıkış", "Transfer"][i]}
            </Button>
          ))}
      </Space>
      <Table<Stock>
        rowKey="materialId"
        loading={stock.isPending}
        dataSource={stock.data?.data}
        pagination={{
          current: page,
          pageSize: 10,
          total: stock.data?.total,
          onChange: setPage,
        }}
        columns={[
          {
            title: "Malzeme",
            render: (_, r) => (
              <Link to={"/inventory/materials/" + r.materialId}>
                {r.code} · {r.name}
              </Link>
            ),
          },
          { title: "Miktar", dataIndex: "quantity" },
          { title: "Birim", dataIndex: "unit", render: (v) => unitLabels[v] },
        ]}
      />
      {admin && detail.data && (
        <>
          <h2>Transfer bağlantıları</h2>
          <InventoryError error={links.error} />
          <Form
            form={linksForm}
            initialValues={{ items: detail.data.links }}
            onFinish={(v) => links.mutate(v)}
          >
            <Form.List name="items">
              {(fields, { add, remove }) => (
                <Space orientation="vertical">
                  {fields.map((f) => (
                    <Space key={f.key}>
                      <Form.Item
                        name={[f.name, "toWarehouseId"]}
                        rules={[{ required: true }]}
                      >
                        <Select
                          placeholder="Hedef depo"
                          style={{ width: 230 }}
                          options={warehouses.data
                            ?.filter((w) => w.id !== id)
                            .map((w) => ({
                              value: w.id,
                              label: w.code + " · " + w.name,
                            }))}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[f.name, "transferHours"]}
                        rules={[{ required: true }]}
                      >
                        <InputNumber
                          min={0.5}
                          max={72}
                          precision={2}
                          addonAfter="saat"
                        />
                      </Form.Item>
                      <Button onClick={() => remove(f.name)}>Kaldır</Button>
                    </Space>
                  ))}
                  <Button onClick={() => add({ transferHours: 1 })}>
                    Bağlantı ekle
                  </Button>
                </Space>
              )}
            </Form.List>
            <Button htmlType="submit" loading={links.isPending}>
              Bağlantıları kaydet
            </Button>
          </Form>
        </>
      )}
      <Modal
        title={
          operation === "in"
            ? "Stok girişi"
            : operation === "out"
              ? "Stok çıkışı"
              : "Depolar arası transfer"
        }
        open={!!operation}
        onCancel={() => setOperation(undefined)}
        onOk={() => form.submit()}
        confirmLoading={move.isPending}
      >
        <InventoryError error={move.error} />
        <Form form={form} layout="vertical" onFinish={(v) => move.mutate(v)}>
          <Form.Item
            name="materialId"
            label="Malzeme"
            rules={[{ required: true }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={materials.data
                ?.filter((m) => m.active && !m.isKit)
                .map((m) => ({ value: m.id, label: m.code + " · " + m.name }))}
            />
          </Form.Item>
          {operation === "transfer" && (
            <Form.Item
              name="toWarehouseId"
              label="Hedef depo"
              rules={[{ required: true }]}
            >
              <Select
                options={warehouses.data
                  ?.filter((w) => w.active && w.id !== id)
                  .map((w) => ({
                    value: w.id,
                    label: w.code + " · " + w.name,
                  }))}
              />
            </Form.Item>
          )}
          <Form.Item
            name="quantity"
            label="Miktar"
            rules={[{ required: true }]}
          >
            <InputNumber min={0.01} precision={2} />
          </Form.Item>
          <Form.Item
            name="note"
            label="Not"
            rules={[{ required: operation === "out", whitespace: true }]}
          >
            <Input.TextArea maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
export function MaterialDetail() {
  const id = Number(useParams().id),
    admin = useSession().account.data?.role === "ADMIN",
    client = useQueryClient();
  const detail = useQuery({
    queryKey: [...inventoryKey, "material", id],
    queryFn: ({ signal }) =>
      get<Material>("/materials/" + id, undefined, signal),
  });
  const { materials } = useInventoryOptions();
  const [quantity, setQuantity] = useState(1);
  const bom = useQuery({
    queryKey: [...inventoryKey, "bom", id, quantity],
    queryFn: ({ signal }) =>
      get<{
        leaves: {
          materialId: number;
          code: string;
          quantity: number;
          unit: string;
        }[];
      }>("/materials/" + id + "/bom", { quantity }, signal),
  });
  const impact = useQuery({
    queryKey: [...inventoryKey, "impact", id],
    queryFn: ({ signal }) =>
      get<{
        kits: { materialId: number; code: string; steps: number }[];
        workOrders: { workOrderId: number; code: string; quantity: number }[];
        totalQuantity: number;
      }>("/materials/" + id + "/impact", undefined, signal),
  });
  const [form] = Form.useForm(),
    [subForm] = Form.useForm();
  const components = useMutation({
    mutationFn: (v: { items: Material["components"] }) =>
      http.put("/materials/" + id + "/components", v),
    onSuccess: () => client.invalidateQueries({ queryKey: inventoryKey }),
  });
  const subs = useMutation({
    mutationFn: (v: { ids: number[] }) =>
      http.put("/materials/" + id + "/substitutes", v),
    onSuccess: () => client.invalidateQueries({ queryKey: inventoryKey }),
  });
  const allDetails = useQuery({
    queryKey: [...inventoryKey, "tree-details", id, materials.data?.length],
    queryFn: async () =>
      Promise.all(
        (materials.data ?? [])
          .filter((m) => m.isKit)
          .map((m) => get<Material>("/materials/" + m.id)),
      ),
    enabled: !!materials.data,
  });
  const map = new Map(
    [...(materials.data ?? []), ...(allDetails.data ?? [])].map((m) => [
      m.id,
      m,
    ]),
  );
  function node(mid: number, amount: number, path: number[] = []): DataNode {
    const m = map.get(mid);
    return {
      key: [...path, mid].join("-"),
      title:
        (m?.code ?? "Malzeme") +
        " · " +
        amount +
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
    <section>
      <PageHeader
        title={m?.name ?? "Malzeme"}
        back="smart"
        crumbs={[
          { label: "Malzemeler", to: "/inventory/materials" },
          { label: m?.code ?? "Malzeme" },
        ]}
      />
      <InventoryError error={detail.error} />
      {m && (
        <Tabs
          items={[
            {
              key: "content",
              label: "İçerik",
              children: (
                <>
                  <InputNumber
                    aria-label="Kit miktarı"
                    min={m.unit === "PIECE" ? 1 : 0.01}
                    precision={m.unit === "PIECE" ? 0 : 2}
                    value={quantity}
                    onChange={(v) => setQuantity(v ?? 1)}
                  />
                  <Tree
                    treeData={[node(id, quantity)]}
                    defaultExpandAll
                    key={allDetails.dataUpdatedAt}
                  />
                  <InventoryError error={bom.error} />
                  <Table
                    rowKey="materialId"
                    dataSource={bom.data?.leaves}
                    pagination={false}
                    columns={[
                      { title: "Alt malzeme toplamı", dataIndex: "code" },
                      { title: "Miktar", dataIndex: "quantity" },
                      {
                        title: "Birim",
                        dataIndex: "unit",
                        render: (v) => unitLabels[v],
                      },
                    ]}
                  />
                  {admin && m.isKit && (
                    <>
                      <h3>Kit içeriğini düzenle</h3>
                      <InventoryError error={components.error} />
                      <Form
                        form={form}
                        initialValues={{ items: m.components }}
                        onFinish={(v) => components.mutate(v)}
                      >
                        <Form.List name="items">
                          {(fields, { add, remove }) => (
                            <Space orientation="vertical">
                              {fields.map((f) => (
                                <Space key={f.key}>
                                  <Form.Item
                                    name={[f.name, "componentId"]}
                                    rules={[{ required: true }]}
                                  >
                                    <Select
                                      style={{ width: 240 }}
                                      placeholder="Bileşen"
                                      options={materials.data
                                        ?.filter((a) => a.id !== id && a.active)
                                        .map((a) => ({
                                          value: a.id,
                                          label: a.code + " · " + a.name,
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
                                Bileşen ekle
                              </Button>
                            </Space>
                          )}
                        </Form.List>
                        <Button
                          htmlType="submit"
                          loading={components.isPending}
                        >
                          İçeriği kaydet
                        </Button>
                      </Form>
                    </>
                  )}
                </>
              ),
            },
            {
              key: "substitutes",
              label: "Muadiller",
              children: (
                <>
                  <InventoryError error={subs.error} />
                  <Form
                    form={subForm}
                    initialValues={{
                      ids: m.substitutes.map((s) => s.substituteId),
                    }}
                    onFinish={(v) => subs.mutate(v)}
                  >
                    <Form.Item name="ids" label="Yönlü muadiller">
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
                      <Button htmlType="submit" loading={subs.isPending}>
                        Muadilleri kaydet
                      </Button>
                    )}
                  </Form>
                </>
              ),
            },
            {
              key: "impact",
              label: "Etki",
              children: (
                <>
                  <InventoryError error={impact.error} />
                  <Table
                    rowKey="materialId"
                    loading={impact.isPending}
                    dataSource={impact.data?.kits}
                    pagination={false}
                    columns={[
                      {
                        title: "Etkilenen kit",
                        render: (_, r) => (
                          <Link to={"/inventory/materials/" + r.materialId}>
                            {r.code}
                          </Link>
                        ),
                      },
                      { title: "Adım", dataIndex: "steps" },
                    ]}
                  />
                  <p>Toplam ihtiyaç: {impact.data?.totalQuantity ?? 0}</p>
                  <Table
                    rowKey="workOrderId"
                    dataSource={impact.data?.workOrders}
                    pagination={false}
                    columns={[
                      {
                        title: "Açık iş emri",
                        render: (_, r) => (
                          <Link to={"/work-orders/" + r.workOrderId}>
                            {r.code}
                          </Link>
                        ),
                      },
                      { title: "Miktar", dataIndex: "quantity" },
                    ]}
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
export function MovementsPage() {
  const [params, setParams] = useSearchParams(),
    filters = movementFilters(params),
    options = useInventoryOptions();
  const query = useQuery({
    queryKey: [...inventoryKey, "movements", filters],
    queryFn: ({ signal }) =>
      get<Page<Movement>>("/stock/movements", filters, signal),
  });
  function filter(key: string, value: unknown) {
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.delete("page");
      if (value) n.set(key, String(value));
      else n.delete(key);
      return n;
    });
  }
  return (
    <section>
      <PageHeader
        title="Stok hareketleri"
        back="smart"
        crumbs={[{ label: "Envanter" }, { label: "Stok hareketleri" }]}
      />
      <Space wrap>
        <Select
          aria-label="Depo"
          placeholder="Depo"
          style={{ width: 200 }}
          allowClear
          value={filters.warehouseId ? Number(filters.warehouseId) : undefined}
          onChange={(v) => filter("warehouseId", v)}
          options={options.warehouses.data?.map((w) => ({
            value: w.id,
            label: w.code,
          }))}
        />
        <Select
          aria-label="Malzeme"
          placeholder="Malzeme"
          style={{ width: 200 }}
          allowClear
          value={filters.materialId ? Number(filters.materialId) : undefined}
          onChange={(v) => filter("materialId", v)}
          options={options.materials.data?.map((m) => ({
            value: m.id,
            label: m.code,
          }))}
        />
        <Select
          aria-label="Hareket türü"
          placeholder="Hareket türü"
          style={{ width: 150 }}
          allowClear
          value={filters.type}
          onChange={(v) => filter("type", v)}
          options={["IN", "OUT", "TRANSFER", "CONSUME"].map((value) => ({
            value,
            label: {
              IN: "Giriş",
              OUT: "Çıkış",
              TRANSFER: "Transfer",
              CONSUME: "Kullanım",
            }[value],
          }))}
        />
        <DatePicker
          aria-label="Başlangıç"
          placeholder="Başlangıç"
          value={filters.from ? dayjs(filters.from) : null}
          onChange={(v) => filter("from", v?.format("YYYY-MM-DD"))}
        />
        <DatePicker
          aria-label="Bitiş"
          placeholder="Bitiş"
          value={filters.to ? dayjs(filters.to) : null}
          onChange={(v) => filter("to", v?.format("YYYY-MM-DD"))}
        />
        <Button onClick={() => setParams({})}>Filtreleri sıfırla</Button>
      </Space>
      <InventoryError error={query.error} />
      <Table<Movement>
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data?.data}
        pagination={{
          current: Number(filters.page),
          pageSize: 10,
          total: query.data?.total,
          onChange: (n) => filter("page", n),
        }}
        columns={[
          {
            title: "Tarih",
            dataIndex: "createdAt",
            render: (v) => dayjs(v).format("DD.MM.YYYY HH:mm"),
          },
          { title: "Tür", dataIndex: "type" },
          { title: "Malzeme", dataIndex: "materialCode" },
          { title: "Kaynak", dataIndex: "fromCode" },
          { title: "Hedef", dataIndex: "toCode" },
          { title: "Miktar", dataIndex: "quantity" },
          { title: "İşlemi yapan", dataIndex: "actorName" },
          { title: "Not", dataIndex: "note" },
        ]}
      />
    </section>
  );
}
