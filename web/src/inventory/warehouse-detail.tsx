import { CompactTable } from "../responsive/compact-table";
import { DeleteOutlined, SaveOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  message,
} from "antd";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { inventoryApi } from "../api/inventory.api";
import { useSession } from "../auth/use-session";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { getLanguage, useTranslation } from "../i18n/language";
import type { Stock, Warehouse } from "./api";
import { inventoryKey } from "./api";
import "./inventory.css";
import { useInventoryLabels } from "./labels";
import { useInventoryColumns } from "./list-columns";
import { useInventoryOptions } from "./options";
import { numberText, validPage } from "./policy";
import { stockQuantity, useStockBalance } from "./stock-balance";
import { StockPreview } from "./stock-preview";
import {
  InventoryEmpty,
  InventoryError,
  QuantityField,
  Refresh,
  StatusBadge,
  StockBadge,
} from "./ui";
export function WarehouseDetail() {
  const t = useTranslation();
  const { unitLabels, typeLabels } = useInventoryLabels();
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
  const [operation, setOperation] = useState<"in" | "out" | "transfer">();
  const [form] = Form.useForm(),
    [linksForm] = Form.useForm(),
    client = useQueryClient();
  const detail = useQuery({
    queryKey: [...inventoryKey, "warehouse", id],
    queryFn: ({ signal }) => inventoryApi.warehouse(id, signal),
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
      inventoryApi.stock(
        id,
        { page, search, hideZero, ...columns.params },
        signal,
      ),
  });
  const selectedMaterial = Form.useWatch("materialId", form);
  const needsStock = operation === "out" || operation === "transfer";
  const quantity = Form.useWatch("quantity", form);
  const destination = Form.useWatch("toWarehouseId", form);
  const material = materials.data?.find((m) => m.id === selectedMaterial);
  const available = useStockBalance(
    id,
    !!operation && (needsStock || !!material),
    needsStock ? undefined : material?.code,
  );
  const target = useStockBalance(
    destination,
    operation === "transfer" && !!destination && !!material,
    material?.code,
  );
  const current = available.isSuccess
    ? stockQuantity(available.data, selectedMaterial)
    : undefined;
  const quantityAvailable = needsStock ? current : undefined;
  const move = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      inventoryApi.move(id, operation!, v),
    onSuccess: async () => {
      setOperation(undefined);
      notice.success(t("İşlem kaydedildi."));
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const links = useMutation({
    mutationFn: (v: { items: Warehouse["links"] }) => inventoryApi.links(id, v),
    onSuccess: () => {
      notice.success(t("İşlem kaydedildi."));
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <section className="inventory-page">
      {holder}
      <PageHeader
        title={detail.data?.name ?? t("Depo")}
        back="smart"
        crumbs={[
          { label: t("Depolar"), to: "/inventory/warehouses" },
          { label: detail.data?.code ?? t("Depo") },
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
                <dt>{t("Depo kodu")}</dt>
                <dd>{detail.data.code}</dd>
              </div>
              <div>
                <dt>{t("Depo türü")}</dt>
                <dd>{typeLabels[detail.data.type]}</dd>
              </div>
              <div>
                <dt>{t("Durum")}</dt>
                <dd>
                  <StatusBadge active={detail.data.active} />
                </dd>
              </div>
              <div>
                <dt>{detail.data.teamId ? t("Bağlı ekip") : t("Konum")}</dt>
                <dd>
                  {detail.data.teamId ? (
                    <ReturnLink to={"/teams/" + detail.data.teamId}>
                      {t("Ekip #")}
                      {detail.data.teamId}
                    </ReturnLink>
                  ) : detail.data.location ? (
                    detail.data.location.lat.toLocaleString(
                      getLanguage() === "en" ? "en-US" : "tr-TR",
                      {
                        maximumFractionDigits: 6,
                      },
                    ) +
                    " / " +
                    detail.data.location.lng.toLocaleString(
                      getLanguage() === "en" ? "en-US" : "tr-TR",
                      {
                        maximumFractionDigits: 6,
                      },
                    )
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
          title={t(
            "Bu depo pasif. Stok hareketi oluşturmak için önce depoyu aktifleştirin.",
          )}
        />
      )}
      <div className="inventory-toolbar inventory-card">
        <Input.Search
          key={search}
          defaultValue={search}
          allowClear
          aria-label={t("Stokta ara")}
          placeholder={t("Stokta ara")}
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
          {t("Sıfır stokları gizle")}
        </Checkbox>
        {write &&
          (["in", "out", "transfer"] as const).map((k, i) => (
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
              {[t("Stok girişi"), t("Stok çıkışı"), t("Transfer")][i]}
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
          {t("Filtreleri temizle")}
        </Button>
        <ReturnLink to={"/inventory/movements?warehouseId=" + id}>
          {t("Hareket geçmişi")}
        </ReturnLink>
      </div>
      <CompactTable<Stock>
        scroll={{ x: 760 }}
        locale={{
          emptyText: <InventoryEmpty text={t("Stok kaydı bulunamadı.")} />,
        }}
        rowKey="materialId"
        loading={stock.isPending}
        dataSource={stock.data?.data}
        pagination={{
          current: page,
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (n: number) => t("{count} kayıt", { count: n }),
          total: stock.data?.total,
          onChange: (n) => stockFilter("page", String(n)),
        }}
        columns={[
          {
            title: columns.title("material", t("Malzeme")),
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
            title: columns.title("quantity", t("Miktar")),
            dataIndex: "quantity",
            align: "right",
            render: numberText,
          },
          {
            title: columns.title("unit", t("Birim")),
            dataIndex: "unit",
            render: (v) => unitLabels[v],
          },
          {
            title: columns.title("availability", t("Stok durumu")),
            render: (_, r) => <StockBadge quantity={r.quantity} />,
          },
        ]}
      />
      {admin && detail.data && (
        <>
          <h2>{t("Transfer bağlantıları")}</h2>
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
                        label={t("Hedef depo")}
                        rules={[
                          { required: true, message: t("Bu alanı doldurun.") },
                        ]}
                      >
                        <Select
                          placeholder={t("Hedef depo")}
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
                        label={t("Transfer süresi (saat)")}
                        rules={[
                          { required: true, message: t("Bu alanı doldurun.") },
                        ]}
                      >
                        <InputNumber
                          min={0.5}
                          max={72}
                          precision={2}
                          addonAfter={t("saat")}
                        />
                      </Form.Item>
                      <Button
                        type="text"
                        danger
                        icon={<DeleteOutlined aria-hidden />}
                        aria-label={t("Bağlantıyı kaldır")}
                        onClick={() => remove(f.name)}
                      />
                    </div>
                  ))}
                  <Button onClick={() => add({ transferHours: 1 })}>
                    {t("Bağlantı ekle")}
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
                {t("Vazgeç")}
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined aria-hidden />}
                htmlType="submit"
                loading={links.isPending}
              >
                {t("Bağlantıları kaydet")}
              </Button>
            </div>
          </Form>
        </>
      )}
      <Modal
        className="inventory-modal"
        width={560}
        okText={t("Kaydet")}
        cancelText={t("Vazgeç")}
        title={
          operation === "in"
            ? t("Stok girişi")
            : operation === "out"
              ? t("Stok çıkışı")
              : t("Depolar arası transfer")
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
            move.error ||
            available.error ||
            (operation === "transfer" && target.error) ||
            materials.error
          }
        />
        <Form form={form} layout="vertical" onFinish={(v) => move.mutate(v)}>
          <Form.Item
            name="materialId"
            label={t("Malzeme")}
            rules={[{ required: true, message: t("Bu alanı doldurun.") }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder={t("Malzeme seçin")}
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
              label={t("Hedef depo")}
              rules={[{ required: true, message: t("Bu alanı doldurun.") }]}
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
          <StockPreview
            operation={operation}
            current={current}
            quantity={quantity}
            unit={material?.unit}
            target={
              target.isSuccess
                ? stockQuantity(target.data, selectedMaterial)
                : undefined
            }
          />
          <Form.Item
            name="note"
            label={t("Not")}
            rules={[
              {
                required: operation === "out",
                whitespace: true,
                message: t("Stok çıkışı için açıklama girin."),
              },
              { max: 500, message: t("Not en fazla 500 karakter olabilir.") },
            ]}
          >
            <Input.TextArea
              placeholder={t("İşleme ilişkin açıklama")}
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
