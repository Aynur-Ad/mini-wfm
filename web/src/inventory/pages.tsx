import { useRowSelection } from "../hooks/use-row-selection";
import { useInventoryColumns } from "./list-columns";
import { RecordActions } from "./record-actions";
import { useTableModel, type TableState } from "../hooks/use-table-view";
import "./inventory.css";
import {
  StatusBadge,
  StockBadge,
  Truncate,
  QuantityField,
  InventoryEmpty,
  Refresh,
} from "./ui";
import { validPage, numberText, quantityError } from "./policy";
import {
  PlusOutlined,
  DeleteOutlined,
  ClearOutlined,
  SaveOutlined,
} from "@ant-design/icons";
import { ReturnLink } from "../components/return-link";
import { useInventoryOptions } from "./options";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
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
  Tree,
  Radio,
  Spin,
  message,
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
  const columns = useInventoryColumns(kind);
  const [notice, holder] = message.useMessage();
  const { account } = useSession(),
    admin = account.data?.role === "ADMIN";
  const [params, setParams] = useSearchParams(),
    page = validPage(params.get("page")),
    search = params.get("search") ?? "";
  const active =
    params.get("active") === "true"
      ? true
      : params.get("active") === "false"
        ? false
        : undefined;
  const query = useQuery({
    enabled: columns.enabled,
    queryKey: [...inventoryKey, kind, page, search, active, columns.params],
    queryFn: ({ signal }) =>
      get<Page<Warehouse | Material>>(
        "/" + kind,
        { page, search, active, ...columns.params },
        signal,
      ),
  });
  const { selected, select, clearButton } = useRowSelection(
    query.data?.data ?? [],
  );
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
    mutationFn: async (v: Record<string, unknown>) => {
      const payload =
        kind === "warehouses"
          ? {
              code: v.code,
              name: v.name,
              active: v.active,
              type: v.type,
              teamId: v.type === "VEHICLE" ? v.teamId : null,
              location: v.type === "VEHICLE" ? null : v.location,
            }
          : {
              code: v.code,
              name: v.name,
              active: v.active,
              unit: v.unit,
              isKit: v.isKit,
            };
      return editing
        ? http.put("/" + kind + "/" + editing.id, payload)
        : http.post("/" + kind, payload);
    },
    onSuccess: async () => {
      setEditing(undefined);
      notice.success("İşlem kaydedildi.");
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => http.delete("/" + kind + "/" + id),
    onSuccess: () => {
      notice.success("İşlem kaydedildi.");
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <section className="inventory-page">
      {holder}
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
              icon={<PlusOutlined aria-hidden />}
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
              {kind === "warehouses" ? "Yeni depo" : "Yeni malzeme"}
            </Button>
          )
        }
      />
      <InventoryError error={query.error || remove.error} />
      <p className="inventory-description">
        {kind === "warehouses"
          ? "Depo tanımlarını, ekip bağlantılarını ve stokları yönetin."
          : "Malzeme tanımlarını, kit içeriklerini ve yönlü muadilleri yönetin."}
      </p>
      <div className="inventory-toolbar inventory-card">
        <Input.Search
          key={search}
          aria-label="Kod veya ad ara"
          placeholder="Kod veya ad ile arayın"
          defaultValue={search}
          allowClear
          onSearch={(v) =>
            setParams((p) => {
              const n = new URLSearchParams(p);
              n.delete("page");
              if (v.trim()) n.set("search", v.trim());
              else n.delete("search");
              return n;
            })
          }
        />
        <Select
          aria-label="Durum"
          placeholder="Tüm durumlar"
          allowClear
          value={active}
          onChange={(v) =>
            setParams((p) => {
              const n = new URLSearchParams(p);
              n.delete("page");
              n.delete("col.active");
              if (v === undefined) n.delete("active");
              else n.set("active", String(v));
              return n;
            })
          }
          options={[
            { value: true, label: "Aktif" },
            { value: false, label: "Pasif" },
          ]}
        />
        <Button
          icon={<ClearOutlined aria-hidden />}
          onClick={() => setParams({})}
        >
          Filtreleri temizle
        </Button>
        {admin && clearButton}
        <Refresh
          loading={query.isFetching}
          onClick={() => void query.refetch()}
        />
      </div>
      <Table<Warehouse | Material>
        rowClassName={(row) =>
          row.id === selected?.id ? "ant-table-row-selected" : ""
        }
        scroll={{ x: 800 }}
        locale={{
          emptyText: (
            <InventoryEmpty text="Filtrelere uygun kayıt bulunamadı." />
          ),
        }}
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data?.data}
        pagination={{
          current: page,
          total: query.data?.total,
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (n: number) => `${n} kayıt`,
          onChange: (n) =>
            setParams((p) => {
              const next = new URLSearchParams(p);
              next.set("page", String(n));
              return next;
            }),
        }}
        columns={[
          {
            title: columns.title("code", "Kod"),
            render: (_, r) => (
              <ReturnLink
                className="inventory-link"
                to={"/inventory/" + kind + "/" + r.id}
              >
                {r.code}
              </ReturnLink>
            ),
          },
          {
            title: columns.title("name", "Ad"),
            dataIndex: "name",
            width: 300,
            render: (v) => <Truncate text={v} />,
          },
          {
            title: columns.title("kind", "Tür / Birim"),
            render: (_, r) =>
              "type" in r
                ? typeLabels[r.type]
                : unitLabels[r.unit] + (r.isKit ? " · Kit" : ""),
          },
          {
            title: columns.title("active", "Durum"),
            render: (_, r) => <StatusBadge active={r.active} />,
          },
          ...(admin
            ? [
                {
                  title: (
                    <RecordActions
                      row={selected}
                      busy={remove.isPending}
                      edit={(row) => {
                        form.resetFields();
                        form.setFieldsValue(row);
                        save.reset();
                        setEditing(row);
                      }}
                      remove={(id) => remove.mutateAsync(id)}
                    />
                  ),
                  width: 112,
                  fixed: "right" as const,
                  align: "center" as const,
                  render: (_: unknown, row: Warehouse | Material) => (
                    <Radio
                      name={"select-" + kind}
                      aria-label={row.code + " kaydını seç"}
                      checked={selected?.id === row.id}
                      onChange={() => select(row.id)}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      <Modal
        className="inventory-modal"
        width={580}
        title={
          (editing ? "Düzenle · " : "Yeni ") +
          (kind === "warehouses" ? "depo" : "malzeme")
        }
        okText={editing ? "Kaydet" : "Oluştur"}
        cancelText="Vazgeç"
        open={editing !== undefined}
        onCancel={() => {
          if (!save.isPending) setEditing(undefined);
        }}
        mask={{ closable: !save.isPending }}
        closable={!save.isPending}
        cancelButtonProps={{ disabled: save.isPending }}
        onOk={() => form.submit()}
        confirmLoading={save.isPending}
        destroyOnHidden
      >
        <InventoryError error={save.error} />
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
          <Form.Item
            name="code"
            label="Kod"
            rules={[
              {
                required: true,
                whitespace: true,
                max: 40,
                message: "1–40 karakterlik bir kod girin.",
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="name"
            label="Ad"
            rules={[
              {
                required: true,
                whitespace: true,
                max: 160,
                message: "1–160 karakterlik bir ad girin.",
              },
            ]}
          >
            <Input />
          </Form.Item>
          {kind === "warehouses" ? (
            <>
              <Form.Item
                name="type"
                label="Tür"
                rules={[{ required: true, message: "Bu alanı doldurun." }]}
              >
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
                      rules={[
                        { required: true, message: "Bu alanı doldurun." },
                      ]}
                      preserve={false}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        placeholder="Aktif ekip seçin"
                        loading={teams.isPending}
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
                        rules={[
                          { required: true, message: "Bu alanı doldurun." },
                        ]}
                        preserve={false}
                      >
                        <InputNumber min={-90} max={90} />
                      </Form.Item>
                      <Form.Item
                        name={["location", "lng"]}
                        label="Boylam"
                        rules={[
                          { required: true, message: "Bu alanı doldurun." },
                        ]}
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
              <Form.Item
                name="unit"
                label="Birim"
                rules={[{ required: true, message: "Bu alanı doldurun." }]}
              >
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
  const [notice, holder] = message.useMessage();
  const id = Number(useParams().id),
    { account } = useSession(),
    write = !!account.data && account.data.role !== "VIEWER",
    admin = account.data?.role === "ADMIN";
  const { warehouses, materials } = useInventoryOptions();
  const columns = useInventoryColumns("stock");
  const [stockParams, setStockParams] = useSearchParams();
  const search = stockParams.get("search") ?? "",
    hideZero = stockParams.get("hideZero") === "true",
    page = validPage(stockParams.get("page"));
  function stockFilter(key: string, value: string) {
    setStockParams((p) => {
      const n = new URLSearchParams(p);
      n.delete("page");
      if (value) n.set(key, value);
      else n.delete(key);
      return n;
    });
  }
  const [operation, setOperation] = useState<string>();
  const [form] = Form.useForm(),
    [linksForm] = Form.useForm(),
    client = useQueryClient();
  const detail = useQuery({
    queryKey: [...inventoryKey, "warehouse", id],
    queryFn: ({ signal }) =>
      get<Warehouse>("/warehouses/" + id, undefined, signal),
  });
  const stock = useQuery({
    enabled: columns.enabled,
    queryKey: [
      ...inventoryKey,
      "stock",
      id,
      page,
      search,
      hideZero,
      columns.params,
    ],
    queryFn: ({ signal }) =>
      get<Page<Stock>>(
        "/warehouses/" + id + "/stock",
        { page, search, hideZero, ...columns.params },
        signal,
      ),
  });
  const selectedMaterial = Form.useWatch("materialId", form);
  const needsStock = operation === "out" || operation === "transfer";
  const available = useQuery({
    queryKey: [...inventoryKey, "available-stock", id],
    queryFn: () =>
      all<Stock>("/warehouses/" + id + "/stock", { hideZero: true }),
    enabled: needsStock,
  });
  const quantityAvailable =
    needsStock && available.isSuccess
      ? (available.data.find((s) => s.materialId === selectedMaterial)
          ?.quantity ?? 0)
      : undefined;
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
      notice.success("İşlem kaydedildi.");
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const links = useMutation({
    mutationFn: (v: { items: Warehouse["links"] }) =>
      http.put("/warehouses/" + id + "/links", v),
    onSuccess: () => {
      notice.success("İşlem kaydedildi.");
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <section className="inventory-page">
      {holder}
      <PageHeader
        title={detail.data?.name ?? "Depo"}
        back="smart"
        crumbs={[
          { label: "Depolar", to: "/inventory/warehouses" },
          { label: detail.data?.code ?? "Depo" },
        ]}
      />
      <InventoryError
        error={
          detail.error || stock.error || materials.error || warehouses.error
        }
      />
      <div className="inventory-card">
        {detail.isPending ? (
          <Spin />
        ) : (
          detail.data && (
            <dl className="inventory-overview">
              <div>
                <dt>Depo kodu</dt>
                <dd>{detail.data.code}</dd>
              </div>
              <div>
                <dt>Depo türü</dt>
                <dd>{typeLabels[detail.data.type]}</dd>
              </div>
              <div>
                <dt>Durum</dt>
                <dd>
                  <StatusBadge active={detail.data.active} />
                </dd>
              </div>
              <div>
                <dt>{detail.data.teamId ? "Bağlı ekip" : "Konum"}</dt>
                <dd>
                  {detail.data.teamId ? (
                    <ReturnLink to={"/teams/" + detail.data.teamId}>
                      Ekip #{detail.data.teamId}
                    </ReturnLink>
                  ) : detail.data.location ? (
                    detail.data.location.lat.toLocaleString("tr-TR", {
                      maximumFractionDigits: 6,
                    }) +
                    " / " +
                    detail.data.location.lng.toLocaleString("tr-TR", {
                      maximumFractionDigits: 6,
                    })
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>
          )
        )}
      </div>
      {detail.data && !detail.data.active && (
        <Alert
          showIcon
          type="info"
          title="Bu depo pasif. Stok hareketi oluşturmak için önce depoyu aktifleştirin."
        />
      )}
      <div className="inventory-toolbar inventory-card">
        <Input.Search
          key={search}
          defaultValue={search}
          allowClear
          aria-label="Stokta ara"
          placeholder="Stokta ara"
          onSearch={(v) => {
            stockFilter("search", v.trim());
          }}
        />
        <Checkbox
          checked={hideZero}
          onChange={(e) => {
            stockFilter("hideZero", e.target.checked ? "true" : "");
          }}
        >
          Sıfır stokları gizle
        </Checkbox>
        {write &&
          ["in", "out", "transfer"].map((k, i) => (
            <Button
              key={k}
              type={k === "in" ? "primary" : "default"}
              disabled={!detail.data?.active}
              onClick={() => {
                form.resetFields();
                move.reset();
                setOperation(k);
              }}
            >
              {["Stok girişi", "Stok çıkışı", "Transfer"][i]}
            </Button>
          ))}
        <Refresh
          loading={stock.isFetching}
          onClick={() =>
            void client.invalidateQueries({ queryKey: inventoryKey })
          }
        />
        <Button
          onClick={() => {
            setStockParams({});
          }}
        >
          Filtreleri temizle
        </Button>
        <ReturnLink to={"/inventory/movements?warehouseId=" + id}>
          Hareket geçmişi
        </ReturnLink>
      </div>
      <Table<Stock>
        scroll={{ x: 760 }}
        locale={{ emptyText: <InventoryEmpty text="Stok kaydı bulunamadı." /> }}
        rowKey="materialId"
        loading={stock.isPending}
        dataSource={stock.data?.data}
        pagination={{
          current: page,
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (n: number) => `${n} kayıt`,
          total: stock.data?.total,
          onChange: (n) => stockFilter("page", String(n)),
        }}
        columns={[
          {
            title: columns.title("material", "Malzeme"),
            render: (_, r) => (
              <ReturnLink
                className="inventory-link"
                to={"/inventory/materials/" + r.materialId}
              >
                {r.code} · {r.name}
              </ReturnLink>
            ),
          },
          {
            title: columns.title("quantity", "Miktar"),
            dataIndex: "quantity",
            align: "right",
            render: numberText,
          },
          {
            title: columns.title("unit", "Birim"),
            dataIndex: "unit",
            render: (v) => unitLabels[v],
          },
          {
            title: columns.title("availability", "Stok durumu"),
            render: (_, r) => <StockBadge quantity={r.quantity} />,
          },
        ]}
      />
      {admin && detail.data && (
        <>
          <h2>Transfer bağlantıları</h2>
          <InventoryError error={links.error} />
          <Form
            form={linksForm}
            layout="vertical"
            key={id}
            initialValues={{ items: detail.data.links }}
            onFinish={(v) => links.mutate(v)}
          >
            <Form.List name="items">
              {(fields, { add, remove }) => (
                <Space orientation="vertical">
                  {fields.map((f) => (
                    <div className="inventory-form-row" key={f.key}>
                      <Form.Item
                        name={[f.name, "toWarehouseId"]}
                        label="Hedef depo"
                        rules={[
                          { required: true, message: "Bu alanı doldurun." },
                        ]}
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
                        label="Transfer süresi (saat)"
                        rules={[
                          { required: true, message: "Bu alanı doldurun." },
                        ]}
                      >
                        <InputNumber
                          min={0.5}
                          max={72}
                          precision={2}
                          addonAfter="saat"
                        />
                      </Form.Item>
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined aria-hidden />}
                        aria-label="Bağlantıyı kaldır"
                        onClick={() => remove(f.name)}
                      />
                    </div>
                  ))}
                  <Button onClick={() => add({ transferHours: 1 })}>
                    Bağlantı ekle
                  </Button>
                </Space>
              )}
            </Form.List>
            <div className="inventory-actions">
              <Button
                onClick={() =>
                  linksForm.setFieldsValue({ items: detail.data?.links })
                }
              >
                Vazgeç
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined aria-hidden />}
                htmlType="submit"
                loading={links.isPending}
              >
                Bağlantıları kaydet
              </Button>
            </div>
          </Form>
        </>
      )}
      <Modal
        className="inventory-modal"
        width={560}
        okText="Kaydet"
        cancelText="Vazgeç"
        title={
          operation === "in"
            ? "Stok girişi"
            : operation === "out"
              ? "Stok çıkışı"
              : "Depolar arası transfer"
        }
        open={!!operation}
        onCancel={() => {
          if (!move.isPending) setOperation(undefined);
        }}
        mask={{ closable: !move.isPending }}
        closable={!move.isPending}
        cancelButtonProps={{ disabled: move.isPending }}
        onOk={() => form.submit()}
        confirmLoading={move.isPending}
        okButtonProps={{
          disabled:
            !detail.data?.active ||
            materials.isPending ||
            !!materials.error ||
            (needsStock && !available.isSuccess),
        }}
      >
        <InventoryError
          error={
            move.error || (needsStock && available.error) || materials.error
          }
        />
        {quantityAvailable !== undefined && (
          <p className="inventory-help">
            Mevcut stok:{" "}
            <strong>
              {numberText(quantityAvailable)}{" "}
              {
                unitLabels[
                  materials.data?.find((m) => m.id === selectedMaterial)
                    ?.unit ?? ""
                ]
              }
            </strong>
          </p>
        )}
        <Form form={form} layout="vertical" onFinish={(v) => move.mutate(v)}>
          <Form.Item
            name="materialId"
            label="Malzeme"
            rules={[{ required: true, message: "Bu alanı doldurun." }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Malzeme seçin"
              loading={
                materials.isPending || (needsStock && available.isPending)
              }
              onChange={() => form.setFieldValue("quantity", undefined)}
              options={materials.data
                ?.filter(
                  (m) =>
                    m.active &&
                    !m.isKit &&
                    (!needsStock ||
                      available.data?.some(
                        (s) => s.materialId === m.id && s.quantity > 0,
                      )),
                )
                .map((m) => ({ value: m.id, label: m.code + " · " + m.name }))}
            />
          </Form.Item>
          {operation === "transfer" && (
            <Form.Item
              name="toWarehouseId"
              label="Hedef depo"
              rules={[{ required: true, message: "Bu alanı doldurun." }]}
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
          <QuantityField
            materials={materials.data}
            available={quantityAvailable}
          />
          <Form.Item
            name="note"
            label="Not"
            rules={[
              {
                required: operation === "out",
                whitespace: true,
                message: "Stok çıkışı için açıklama girin.",
              },
              { max: 500, message: "Not en fazla 500 karakter olabilir." },
            ]}
          >
            <Input.TextArea
              placeholder="İşleme ilişkin açıklama"
              rows={3}
              showCount
              maxLength={500}
            />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
function useDetailTable<
  T extends { code: string; quantity?: number; steps?: number; unit?: string },
>(rows: T[], label: string, withUnit = false) {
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
        label: "Miktar",
        kind: "number",
        value: (r) => r.quantity,
      },
      { key: "steps", label: "Adım", kind: "number", value: (r) => r.steps },
      {
        key: "unit",
        label: "Birim",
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
  const [notice, holder] = message.useMessage();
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
    enabled:
      !!detail.data &&
      !quantityError(quantity, detail.data.unit) &&
      quantity <= 1000000,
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
  const leaves = useDetailTable(
    bom.data?.leaves ?? [],
    "Alt malzeme toplamı",
    true,
  );
  const kits = useDetailTable(impact.data?.kits ?? [], "Etkilenen kit");
  const affected = useDetailTable(
    impact.data?.workOrders ?? [],
    "Açık iş emri",
  );
  const [form] = Form.useForm(),
    [subForm] = Form.useForm();
  const components = useMutation({
    mutationFn: (v: { items: Material["components"] }) =>
      http.put("/materials/" + id + "/components", v),
    onSuccess: () => {
      notice.success("İşlem kaydedildi.");
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const subs = useMutation({
    mutationFn: (v: { ids: number[] }) =>
      http.put("/materials/" + id + "/substitutes", v),
    onSuccess: () => {
      notice.success("İşlem kaydedildi.");
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const allDetails = useQuery({
    queryKey: [...inventoryKey, "tree-details", id, detail.dataUpdatedAt],
    queryFn: async ({ signal }) => {
      const rows = new Map<number, Material>();
      async function visit(row: Material): Promise<void> {
        if (rows.has(row.id)) return;
        rows.set(row.id, row);
        await Promise.all(
          (row.components ?? []).map(async (c) => {
            if (!rows.has(c.componentId))
              await visit(
                await get<Material>(
                  "/materials/" + c.componentId,
                  undefined,
                  signal,
                ),
              );
          }),
        );
      }
      if (detail.data) await visit(detail.data);
      return [...rows.values()];
    },
    enabled: !!detail.data,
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
        title={m?.name ?? "Malzeme"}
        back="smart"
        crumbs={[
          { label: "Malzemeler", to: "/inventory/materials" },
          { label: m?.code ?? "Malzeme" },
        ]}
      />
      <InventoryError
        error={detail.error || materials.error || allDetails.error}
      />
      {m && (
        <div className="inventory-card">
          <dl className="inventory-overview">
            <div>
              <dt>Malzeme kodu</dt>
              <dd>{m.code}</dd>
            </div>
            <div>
              <dt>Birim</dt>
              <dd>{unitLabels[m.unit]}</dd>
            </div>
            <div>
              <dt>Yapı</dt>
              <dd>{m.isKit ? "Kit" : "Alt malzeme"}</dd>
            </div>
            <div>
              <dt>Durum</dt>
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
              label: "İçerik",
              children: (
                <>
                  <InputNumber
                    aria-label="Kit miktarı"
                    max={1000000}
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
                    dataSource={leaves.rows}
                    scroll={{ x: 520 }}
                    loading={bom.isFetching}
                    locale={{
                      emptyText: (
                        <InventoryEmpty text="Gösterilecek ihtiyaç bulunamadı." />
                      ),
                    }}
                    pagination={false}
                    columns={leaves.decorate([
                      {
                        key: "code",
                        title: "Alt malzeme toplamı",
                        dataIndex: "code",
                      },
                      {
                        key: "quantity",
                        title: "Miktar",
                        dataIndex: "quantity",
                        align: "right",
                        render: numberText,
                      },
                      {
                        key: "unit",
                        title: "Birim",
                        dataIndex: "unit",
                        render: (v) => unitLabels[v],
                      },
                    ])}
                  />
                  {admin && m.isKit && (
                    <>
                      <h3>Kit içeriğini düzenle</h3>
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
                                    label="Bileşen"
                                    rules={[
                                      {
                                        required: true,
                                        message: "Bu alanı doldurun.",
                                      },
                                    ]}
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
                                    aria-label="Bileşeni kaldır"
                                    onClick={() => remove(f.name)}
                                  />
                                </div>
                              ))}
                              <Button onClick={() => add({ quantity: 1 })}>
                                Bileşen ekle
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
                            Vazgeç
                          </Button>
                          <Button
                            type="primary"
                            htmlType="submit"
                            icon={<SaveOutlined aria-hidden />}
                            loading={components.isPending}
                          >
                            İçeriği kaydet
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
                      <div className="inventory-actions">
                        <Button
                          onClick={() =>
                            subForm.setFieldsValue({
                              ids: m.substitutes.map((s) => s.substituteId),
                            })
                          }
                        >
                          Vazgeç
                        </Button>
                        <Button
                          type="primary"
                          htmlType="submit"
                          icon={<SaveOutlined aria-hidden />}
                          loading={subs.isPending}
                        >
                          Muadilleri kaydet
                        </Button>
                      </div>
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
                    dataSource={kits.rows}
                    scroll={{ x: 520 }}
                    pagination={false}
                    columns={kits.decorate([
                      {
                        key: "code",
                        title: "Etkilenen kit",
                        render: (_, r) => (
                          <ReturnLink
                            className="inventory-link"
                            to={"/inventory/materials/" + r.materialId}
                          >
                            {r.code}
                          </ReturnLink>
                        ),
                      },
                      { key: "steps", title: "Adım", dataIndex: "steps" },
                    ])}
                  />
                  <p className="inventory-help">
                    Toplam ihtiyaç:{" "}
                    <strong>
                      {numberText(impact.data?.totalQuantity)}{" "}
                      {unitLabels[m.unit]}
                    </strong>
                  </p>
                  <Table
                    rowKey="workOrderId"
                    dataSource={affected.rows}
                    scroll={{ x: 520 }}
                    pagination={false}
                    columns={affected.decorate([
                      {
                        key: "code",
                        title: "Açık iş emri",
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
                        title: "Miktar",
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
export function MovementsPage() {
  const columns = useInventoryColumns("movements");
  const [params, setParams] = useSearchParams(),
    filters = movementFilters(params),
    options = useInventoryOptions();
  const query = useQuery({
    enabled: columns.enabled,
    queryKey: [...inventoryKey, "movements", filters, columns.params],
    queryFn: ({ signal }) =>
      get<Page<Movement>>(
        "/stock/movements",
        { ...filters, ...columns.params },
        signal,
      ),
  });
  function filter(key: string, value: unknown) {
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.delete("page");
      if (key === "type") n.delete("col.type");
      if (value) n.set(key, String(value));
      else n.delete(key);
      return n;
    });
  }
  return (
    <section className="inventory-page">
      <PageHeader
        title="Stok hareketleri"
        back="smart"
        crumbs={[{ label: "Envanter" }, { label: "Stok hareketleri" }]}
      />
      <div className="inventory-toolbar inventory-card">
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
          format="DD.MM.YYYY"
          disabledDate={(d) =>
            !!filters.to && d.isAfter(dayjs(filters.to), "day")
          }
          placeholder="Başlangıç"
          value={filters.from ? dayjs(filters.from) : null}
          onChange={(v) => filter("from", v?.format("YYYY-MM-DD"))}
        />
        <DatePicker
          aria-label="Bitiş"
          format="DD.MM.YYYY"
          disabledDate={(d) =>
            !!filters.from && d.isBefore(dayjs(filters.from), "day")
          }
          placeholder="Bitiş"
          value={filters.to ? dayjs(filters.to) : null}
          onChange={(v) => filter("to", v?.format("YYYY-MM-DD"))}
        />
        <Button
          icon={<ClearOutlined aria-hidden />}
          onClick={() => setParams({})}
        >
          Filtreleri temizle
        </Button>
        <Refresh
          loading={query.isFetching}
          onClick={() => void query.refetch()}
        />
      </div>
      <InventoryError
        error={
          query.error || options.warehouses.error || options.materials.error
        }
      />
      <Table<Movement>
        scroll={{ x: 1540 }}
        locale={{
          emptyText: (
            <InventoryEmpty text="Bu filtrelerde stok hareketi bulunamadı." />
          ),
        }}
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data?.data}
        pagination={{
          current: Number(filters.page),
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (n: number) => `${n} kayıt`,
          total: query.data?.total,
          onChange: (n) => filter("page", n),
        }}
        columns={[
          {
            title: columns.title("createdAt", "Tarih"),
            dataIndex: "createdAt",
            render: (v) => dayjs(v).format("DD.MM.YYYY HH:mm"),
          },
          {
            title: columns.title("type", "Tür"),
            dataIndex: "type",
            render: (v) => (
              <span
                className={
                  "inventory-badge " +
                  (v === "IN"
                    ? "inventory-badge--success"
                    : v === "OUT"
                      ? "inventory-badge--danger"
                      : "inventory-badge--quiet")
                }
              >
                {{
                  IN: "Stok girişi",
                  OUT: "Stok çıkışı",
                  TRANSFER: "Transfer",
                  CONSUME: "İş emrinde kullanım",
                }[v as string] ?? v}
              </span>
            ),
          },
          {
            title: columns.title("material", "Malzeme"),
            render: (_, r) => (
              <ReturnLink to={"/inventory/materials/" + r.materialId}>
                {r.materialCode}
              </ReturnLink>
            ),
          },
          {
            title: columns.title("source", "Kaynak"),
            render: (_, r) =>
              r.fromWarehouseId ? (
                <ReturnLink to={"/inventory/warehouses/" + r.fromWarehouseId}>
                  {r.fromCode}
                </ReturnLink>
              ) : (
                "—"
              ),
          },
          {
            title: columns.title("target", "Hedef"),
            render: (_, r) =>
              r.toWarehouseId ? (
                <ReturnLink to={"/inventory/warehouses/" + r.toWarehouseId}>
                  {r.toCode}
                </ReturnLink>
              ) : (
                "—"
              ),
          },
          {
            title: columns.title("quantity", "Miktar"),
            align: "right",
            render: (_, r) =>
              numberText(r.quantity) + " " + (unitLabels[r.unit] ?? ""),
          },
          {
            title: columns.title("actor", "İşlemi yapan"),
            dataIndex: "actorName",
            render: (v) => <Truncate text={v} />,
          },
          {
            title: columns.title("order", "İş emri"),
            render: (_, r) =>
              r.workOrderId ? (
                <ReturnLink to={"/work-orders/" + r.workOrderId}>
                  #{r.workOrderId}
                </ReturnLink>
              ) : (
                "—"
              ),
          },
          {
            title: columns.title("note", "Not"),
            dataIndex: "note",
            width: 200,
            render: (v) => <Truncate text={v} />,
          },
        ]}
      />
    </section>
  );
}
