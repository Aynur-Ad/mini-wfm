import { CompactTable, FilterToggle } from "../responsive/compact-table";
import { ClearOutlined, PlusOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  message,
} from "antd";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { inventoryApi } from "../api/inventory.api";
import { useSession } from "../auth/use-session";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { useRowSelection } from "../hooks/use-row-selection";
import { useTranslation } from "../i18n/language";
import type { Material, Warehouse } from "./api";
import { inventoryKey } from "./api";
import "./inventory.css";
import { useInventoryLabels } from "./labels";
import { useInventoryColumns } from "./list-columns";
import { validPage } from "./policy";
import { RecordActions } from "./record-actions";
import {
  InventoryEmpty,
  InventoryError,
  Refresh,
  StatusBadge,
  Truncate,
} from "./ui";
export function InventoryList({ kind }: { kind: "warehouses" | "materials" }) {
  const t = useTranslation();
  const { unitLabels, typeLabels, nameLabel } = useInventoryLabels();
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
      inventoryApi.list(
        kind,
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
    queryFn: ({ signal }) => inventoryApi.teams(signal),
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
      return inventoryApi.save(kind, payload, editing?.id);
    },
    onSuccess: async () => {
      setEditing(undefined);
      notice.success(t("İşlem kaydedildi."));
      await client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => inventoryApi.remove(kind, id),
    onSuccess: () => {
      notice.success(t("İşlem kaydedildi."));
      return client.invalidateQueries({ queryKey: inventoryKey });
    },
  });
  return (
    <section className="inventory-page">
      {holder}
      <PageHeader
        title={kind === "warehouses" ? t("Depolar") : t("Malzemeler")}
        back="smart"
        crumbs={[
          { label: t("Envanter") },
          { label: kind === "warehouses" ? t("Depolar") : t("Malzemeler") },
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
              {kind === "warehouses" ? t("Yeni depo") : t("Yeni malzeme")}
            </Button>
          )
        }
      />
      <InventoryError error={query.error || remove.error} />
      <p className="inventory-description">
        {kind === "warehouses"
          ? t("Depo tanımlarını, ekip bağlantılarını ve stokları yönetin.")
          : t(
              "Malzeme tanımlarını, kit içeriklerini ve yönlü muadilleri yönetin.",
            )}
      </p>
      <div className="inventory-toolbar inventory-card">
        <Input.Search
          key={search}
          aria-label={t("Kod veya ad ara")}
          placeholder={t("Kod veya ad ile arayın")}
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
        <FilterToggle
          count={columns.filterCount + Number(active !== undefined)}
        />
        <Select
          aria-label={t("Durum")}
          placeholder={t("Tüm durumlar")}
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
            { value: true, label: t("Aktif") },
            { value: false, label: t("Pasif") },
          ]}
        />
        <Button
          icon={<ClearOutlined aria-hidden />}
          onClick={() => setParams({})}
        >
          {t("Filtreleri temizle")}
        </Button>
        {admin && clearButton}
        <Refresh
          loading={query.isFetching}
          onClick={() => void query.refetch()}
        />
      </div>
      <CompactTable<Warehouse | Material>
        selectionLabel={
          selected ? selected.code + " · " + selected.name : undefined
        }
        rowClassName={(row) =>
          row.id === selected?.id ? "ant-table-row-selected" : ""
        }
        scroll={{ x: 800 }}
        locale={{
          emptyText: (
            <InventoryEmpty text={t("Filtrelere uygun kayıt bulunamadı.")} />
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
          showTotal: (n: number) => t("{count} kayıt", { count: n }),
          onChange: (n) =>
            setParams((p) => {
              const next = new URLSearchParams(p);
              next.set("page", String(n));
              return next;
            }),
        }}
        columns={[
          {
            title: columns.title("code", t("Kod")),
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
            title: columns.title("name", nameLabel),
            dataIndex: "name",
            width: 300,
            render: (v) => <Truncate text={v} />,
          },
          {
            title: columns.title("kind", t("Tür / Birim")),
            render: (_, r) =>
              "type" in r
                ? typeLabels[r.type]
                : unitLabels[r.unit] + (r.isKit ? " · Kit" : ""),
          },
          {
            title: columns.title("active", t("Durum")),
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
                      aria-label={t("{code} kaydını seç", { code: row.code })}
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
          kind === "warehouses"
            ? editing
              ? t("Düzenle · depo")
              : t("Yeni depo")
            : editing
              ? t("Düzenle · malzeme")
              : t("Yeni malzeme")
        }
        okText={editing ? t("Kaydet") : t("Oluştur")}
        cancelText={t("Vazgeç")}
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
            label={t("Kod")}
            rules={[
              {
                required: true,
                whitespace: true,
                max: 40,
                message: t("1–40 karakterlik bir kod girin."),
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="name"
            label={nameLabel}
            rules={[
              {
                required: true,
                whitespace: true,
                max: 160,
                message: t("1–160 karakterlik bir ad girin."),
              },
            ]}
          >
            <Input />
          </Form.Item>
          {kind === "warehouses" ? (
            <>
              <Form.Item
                name="type"
                label={t("Tür")}
                rules={[{ required: true, message: t("Bu alanı doldurun.") }]}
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
                      label={t("Ekip")}
                      rules={[
                        { required: true, message: t("Bu alanı doldurun.") },
                      ]}
                      preserve={false}
                    >
                      <Select
                        showSearch
                        optionFilterProp="label"
                        placeholder={t("Aktif ekip seçin")}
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
                        label={t("Enlem")}
                        rules={[
                          { required: true, message: t("Bu alanı doldurun.") },
                        ]}
                        preserve={false}
                      >
                        <InputNumber min={-90} max={90} />
                      </Form.Item>
                      <Form.Item
                        name={["location", "lng"]}
                        label={t("Boylam")}
                        rules={[
                          { required: true, message: t("Bu alanı doldurun.") },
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
                label={t("Birim")}
                rules={[{ required: true, message: t("Bu alanı doldurun.") }]}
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
                <Checkbox disabled={!!editing}>{t("Kit")}</Checkbox>
              </Form.Item>
            </>
          )}
          <Form.Item name="active" valuePropName="checked">
            <Checkbox>{t("Aktif")}</Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
