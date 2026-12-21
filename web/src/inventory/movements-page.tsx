import { CompactTable, FilterToggle } from "../responsive/compact-table";
import { ClearOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, DatePicker, Select } from "antd";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";
import { inventoryApi } from "../api/inventory.api";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { dateTimeFormat, useLanguage, useTranslation } from "../i18n/language";
import type { Movement } from "./api";
import { inventoryKey, movementFilters } from "./api";
import "./inventory.css";
import { useInventoryLabels } from "./labels";
import { useInventoryColumns } from "./list-columns";
import { useInventoryOptions } from "./options";
import { numberText } from "./policy";
import { InventoryEmpty, InventoryError, Refresh, Truncate } from "./ui";
export function MovementsPage() {
  const t = useTranslation();
  const dateFormat = useLanguage() === "en" ? "DD MMM YYYY" : "DD.MM.YYYY";
  const { unitLabels } = useInventoryLabels();
  const columns = useInventoryColumns("movements");
  const [params, setParams] = useSearchParams(),
    filters = movementFilters(params),
    options = useInventoryOptions();
  const query = useQuery({
    enabled: columns.enabled,
    queryKey: [...inventoryKey, "movements", filters, columns.params],
    queryFn: ({ signal }) =>
      inventoryApi.movements({ ...filters, ...columns.params }, signal),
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
        title={t("Stok hareketleri")}
        back="smart"
        crumbs={[{ label: t("Envanter") }, { label: t("Stok hareketleri") }]}
      />
      <div className="inventory-toolbar inventory-card">
        <FilterToggle
          count={
            columns.filterCount +
            [filters.materialId, filters.warehouseId, filters.type].filter(
              Boolean,
            ).length
          }
        />
        <Select
          aria-label={t("Depo")}
          placeholder={t("Depo")}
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
          aria-label={t("Malzeme")}
          placeholder={t("Malzeme")}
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
          aria-label={t("Hareket türü")}
          placeholder={t("Hareket türü")}
          style={{ width: 150 }}
          allowClear
          value={filters.type}
          onChange={(v) => filter("type", v)}
          options={["IN", "OUT", "TRANSFER", "CONSUME"].map((value) => ({
            value,
            label: {
              IN: t("Stok girişi"),
              OUT: t("Stok çıkışı"),
              TRANSFER: t("Transfer"),
              CONSUME: t("Kullanım"),
            }[value],
          }))}
        />
        <DatePicker
          aria-label={t("Başlangıç")}
          format={dateFormat}
          disabledDate={(d) =>
            !!filters.to && d.isAfter(dayjs(filters.to), "day")
          }
          placeholder={t("Başlangıç")}
          value={filters.from ? dayjs(filters.from) : null}
          onChange={(v) => filter("from", v?.format("YYYY-MM-DD"))}
        />
        <DatePicker
          aria-label={t("Bitiş")}
          format={dateFormat}
          disabledDate={(d) =>
            !!filters.from && d.isBefore(dayjs(filters.from), "day")
          }
          placeholder={t("Bitiş")}
          value={filters.to ? dayjs(filters.to) : null}
          onChange={(v) => filter("to", v?.format("YYYY-MM-DD"))}
        />
        <Button
          icon={<ClearOutlined aria-hidden />}
          onClick={() => setParams({})}
        >
          {t("Filtreleri temizle")}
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
      <CompactTable<Movement>
        scroll={{ x: 1540 }}
        locale={{
          emptyText: (
            <InventoryEmpty
              text={t("Bu filtrelerde stok hareketi bulunamadı.")}
            />
          ),
        }}
        rowKey="id"
        loading={query.isPending}
        dataSource={query.data?.data}
        pagination={{
          current: Number(filters.page),
          pageSize: 10,
          showSizeChanger: false,
          showTotal: (n: number) => t("{count} kayıt", { count: n }),
          total: query.data?.total,
          onChange: (n) => filter("page", n),
        }}
        columns={[
          {
            title: columns.title("createdAt", t("Tarih")),
            dataIndex: "createdAt",
            render: (v) => dayjs(v).format(dateTimeFormat()),
          },
          {
            title: columns.title("type", t("Tür")),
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
                  IN: t("Stok girişi"),
                  OUT: t("Stok çıkışı"),
                  TRANSFER: t("Transfer"),
                  CONSUME: t("İş emrinde kullanım"),
                }[v as string] ?? v}
              </span>
            ),
          },
          {
            title: columns.title("material", t("Malzeme")),
            render: (_, r) => (
              <ReturnLink to={"/inventory/materials/" + r.materialId}>
                {r.materialCode}
              </ReturnLink>
            ),
          },
          {
            title: columns.title("source", t("Kaynak")),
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
            title: columns.title("target", t("Hedef")),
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
            title: columns.title("quantity", t("Miktar")),
            align: "right",
            render: (_, r) =>
              numberText(r.quantity) + " " + (unitLabels[r.unit] ?? ""),
          },
          {
            title: columns.title("actor", t("İşlemi yapan")),
            dataIndex: "actorName",
            render: (v) => <Truncate text={v} />,
          },
          {
            title: columns.title("order", t("İş emri")),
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
            title: columns.title("note", t("Not")),
            dataIndex: "note",
            width: 200,
            render: (v) => <Truncate text={v} />,
          },
        ]}
      />
    </section>
  );
}
