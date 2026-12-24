import { brand } from "../brand";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Select,
  Modal,
  Popconfirm,
  Space,
  Spin,
  Tag,
  Switch,
  Tooltip,
  message,
} from "antd";
import {
  CheckCircleOutlined,
  ClearOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  LockOutlined,
  PlusOutlined,
  LinkOutlined,
  DisconnectOutlined,
  ReloadOutlined,
  RightOutlined,
} from "@ant-design/icons";
import { useSession } from "../auth/use-session";
import { PageHeader } from "../components/page-header";
import { useLanguage, useTranslation } from "../i18n/language";
import { useFailureCatalog } from "../catalog/use-failure-catalog";
import { useCodeOptions } from "../catalog/use-code-options";
import { mutateCatalog, exportCatalog } from "../services/failureCodeService";
import type {
  CatalogNode,
  CatalogAction,
  ChainContext,
} from "../catalog/catalog-types";
import { faultCodeFields } from "../work-orders/fault-codes";
import { apiErrorMessage } from "../api/http";
import "./failure-code-admin.css";
const prefixes = ["ARZ", "SBP", "KNK", "CZM"];
const columnTitles = [
  "Neden Kodları",
  "Sebep Kodları",
  "Kök Neden Kodları",
  "Çözüm Kodları",
] as const;
interface Editor {
  revision?: number;
  index: number;
  node?: CatalogNode;
  parentId: string | null;
}
export function FailureCodeAdminPage() {
  const t = useTranslation(),
    { account } = useSession(),
    navigate = useNavigate();
  const allowed = account.data?.role === "ADMIN";
  useEffect(() => {
    if (account.data && !allowed) {
      void message.warning(t("Bu sayfaya yalnızca Yönetici erişebilir."));
      void navigate("/dashboard", { replace: true });
    }
  }, [account.data, allowed, navigate, t]);
  if (account.isPending) return <Spin />;
  if (!allowed)
    return <Alert type="warning" showIcon title={t("Yetkisiz erişim")} />;
  return <CatalogManager />;
}
function CatalogColumn({
  index,
  parent,
  canManageChain,
  chosen,
  pending,
  select,
  clear,
  edit,
  remove,
  toggle,
  context,
  link,
  unlink,
}: {
  index: number;
  context: ChainContext;
  link: () => void;
  unlink: (node: CatalogNode) => Promise<void>;
  parent: CatalogNode | null;
  canManageChain: boolean;
  chosen: CatalogNode | null;
  pending: boolean;
  select: (node: CatalogNode) => void;
  clear: () => void;
  edit: (value: Editor) => void;
  remove: (id: number) => Promise<void>;
  toggle: (node: CatalogNode, active: boolean) => Promise<void>;
}) {
  const t = useTranslation(),
    language = useLanguage(),
    [search, setSearch] = useState(""),
    [scroll, setScroll] = useState({ key: "", top: 0 });
  const listKey = JSON.stringify([context, search]);
  const scrollTop = scroll.key === listKey ? scroll.top : 0;
  const managementHint = t(
    "Zincir eklemek veya ayırmak için önceki gruplardan birer kod seçin.",
  );
  const query = useCodeOptions(
    faultCodeFields[index].key,
    undefined,
    search,
    true,
    true,
    context,
    Object.keys(context).length === 0,
    true,
  );
  const start = Math.max(0, Math.floor(scrollTop / 160) - 3),
    visible = query.rows.slice(start, start + 14);
  return (
    <section
      className="catalog-column"
      aria-labelledby={`catalog-column-${index}`}
    >
      <header>
        <div>
          <span className="catalog-step">{index + 1}</span>
          <h3 id={`catalog-column-${index}`}>
            {t(columnTitles[index])} <small>({prefixes[index]})</small>
          </h3>
        </div>
        <Space size={2}>
          {chosen && (
            <Tooltip title={t("Seçimi temizle")}>
              <Button
                size="small"
                type="text"
                disabled={pending}
                aria-label={`${t(columnTitles[index])} ${t("Seçimi temizle")}`}
                icon={<ClearOutlined aria-hidden />}
                onClick={() => {
                  setSearch("");
                  setScroll({ key: "", top: 0 });
                  clear();
                }}
              />
            </Tooltip>
          )}
          {index > 0 && (
            <Tooltip
              title={
                canManageChain ? t("Mevcut kodu zincire bağla") : managementHint
              }
            >
              <Button
                size="small"
                type="text"
                icon={<LinkOutlined />}
                aria-label={`${t(columnTitles[index])} ${t("Mevcut kodu zincire bağla")}`}
                disabled={!canManageChain || pending}
                onClick={link}
              />
            </Tooltip>
          )}
          <Button
            size="small"
            type="text"
            icon={<PlusOutlined aria-hidden />}
            disabled={!canManageChain || pending}
            onClick={() => edit({ index, parentId: parent?.code ?? null })}
          >
            {t("Ekle")}
          </Button>
        </Space>
      </header>
      <div className="catalog-parent">
        <Space size={4} wrap>
          {chosen && <Tag color="cyan">{chosen.code}</Tag>}
          {Object.values(context).length ? (
            Object.values(context).map((code) => <Tag key={code}>{code}</Tag>)
          ) : (
            <span>{t("Tüm zincirler")}</span>
          )}
        </Space>
        <span>{query.total}</span>
      </div>
      {!canManageChain && (
        <p className="catalog-chain-hint">{managementHint}</p>
      )}
      <Input.Search
        allowClear
        placeholder={t("Kod veya açıklama ara")}
        aria-label={`${t(faultCodeFields[index].label)} ${t("Ara")}`}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setScroll({ key: "", top: 0 });
        }}
      />
      <div
        className="catalog-node-list catalog-virtual-list"
        key={listKey}
        onScroll={(event) => {
          const el = event.currentTarget;
          setScroll({ key: listKey, top: el.scrollTop });
          if (
            el.scrollHeight - el.scrollTop - el.clientHeight < 160 &&
            query.hasNextPage &&
            !query.isFetching
          )
            void query.fetchNextPage();
        }}
        aria-busy={query.isFetching}
      >
        {query.isError ? (
          <Alert
            type="error"
            title={t("Kodlar yüklenemedi.")}
            action={
              <Button onClick={() => void query.refetch()}>
                {t("Tekrar dene")}
              </Button>
            }
          />
        ) : query.isPending ? (
          <div className="catalog-column-empty">
            <Spin />
          </div>
        ) : !query.rows.length ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={t("Kayıt bulunamadı")}
          />
        ) : (
          <>
            <div
              style={{ height: query.rows.length * 160, position: "relative" }}
              role="list"
              aria-label={t(columnTitles[index])}
            >
              {visible.map((node, offset) => (
                <div
                  role="listitem"
                  key={node.id}
                  style={{
                    position: "absolute",
                    top: (start + offset) * 160,
                    left: 0,
                    right: 0,
                    height: 151,
                  }}
                  className={
                    "catalog-node" +
                    (chosen?.id === node.id ? " selected" : "") +
                    (!node.active ? " is-inactive" : "")
                  }
                >
                  <div className="catalog-node-main">
                    <button
                      className="catalog-node-select"
                      aria-pressed={chosen?.id === node.id}
                      onClick={() => select(node)}
                    >
                      <span className="catalog-node-code">
                        {node.code} {!node.active && <Tag>{t("Pasif")}</Tag>}
                      </span>
                      <span className="catalog-node-description">
                        {language === "en"
                          ? node.descriptionEn
                          : node.description}
                      </span>
                      {index < 3 && (
                        <span className="catalog-node-children">
                          {t("Alt kod")}
                          <RightOutlined aria-hidden />
                        </span>
                      )}
                    </button>
                    <div className="catalog-mapping">
                      {node.mappingCode && (
                        <div className="catalog-mapping-row">
                          <span title={node.mappingCode}>
                            Map: {node.mappingCode}
                          </span>
                          <Tooltip title={t("Mapping Kodunu Kopyala")}>
                            <Button
                              type="text"
                              size="small"
                              aria-label={`${node.code} ${t("Mapping Kodunu Kopyala")}`}
                              icon={<CopyOutlined aria-hidden />}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    node.mappingCode!,
                                  );
                                  void message.success(
                                    t("Mapping kodu kopyalandı"),
                                  );
                                } catch {
                                  void message.error(
                                    t("Mapping kodu kopyalanamadı"),
                                  );
                                }
                              }}
                            />
                          </Tooltip>
                        </div>
                      )}
                      <small
                        title={
                          node.updatedBy
                            ? `${t("Son Güncelleyen")}: ${node.updatedBy}`
                            : undefined
                        }
                      >
                        {t("Güncelleme")}:{" "}
                        {node.updatedAt &&
                        Number.isFinite(Date.parse(node.updatedAt))
                          ? new Date(node.updatedAt).toLocaleString(
                              language === "en" ? "en-GB" : "tr-TR",
                              {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )
                          : "—"}
                      </small>
                    </div>
                  </div>
                  <div className="catalog-node-actions">
                    <Switch
                      size="small"
                      checked={node.active}
                      disabled={pending}
                      aria-label={`${node.code} ${t("Aktif Durum")}`}
                      onChange={(active) => {
                        if (!active && index < 3)
                          Modal.confirm({
                            title: t("Kod pasife alınsın mı?"),
                            content: t(
                              "Kodun kullanıldığı zincirler seçimde sunulmaz. Diğer kodların aktiflik durumu korunur.",
                            ),
                            okText: t("Pasife Al"),
                            cancelText: t("Vazgeç"),
                            onOk: () => toggle(node, active),
                          });
                        else void toggle(node, active);
                      }}
                    />
                    <Tooltip title={t("Düzenle")}>
                      <Button
                        type="text"
                        size="small"
                        disabled={pending}
                        aria-label={`${node.code} ${t("Düzenle")}`}
                        icon={<EditOutlined aria-hidden />}
                        onClick={() =>
                          edit({ index, node, parentId: parent?.code ?? null })
                        }
                      />
                    </Tooltip>
                    {index > 0 && (
                      <Tooltip
                        title={
                          canManageChain ? t("Zincirden ayır") : managementHint
                        }
                      >
                        <Popconfirm
                          disabled={!canManageChain || pending}
                          title={t("Bu zincir bağlantısı kaldırılsın mı?")}
                          description={
                            <>
                              <strong>
                                {[
                                  ...Object.entries(context)
                                    .filter(([key]) =>
                                      faultCodeFields
                                        .slice(0, index)
                                        .some((field) => field.key === key),
                                    )
                                    .map(([, code]) => code),
                                  node.code,
                                ].join(" → ")}
                              </strong>
                              <p>
                                {t(
                                  "Bu yoldaki alt bağlantılar da kaldırılır. Kod tanımları korunur.",
                                )}
                              </p>
                            </>
                          }
                          onConfirm={() => unlink(node)}
                          okText={t("Kaldır")}
                          cancelText={t("Vazgeç")}
                        >
                          <Button
                            type="text"
                            size="small"
                            disabled={!canManageChain || pending}
                            icon={<DisconnectOutlined />}
                            aria-label={`${node.code} ${t("Zincirden ayır")}`}
                          />
                        </Popconfirm>
                      </Tooltip>
                    )}
                    <Popconfirm
                      title={t("Kod silinsin mi?")}
                      description={t(
                        "Kod tüm zincirlerde seçimlerden kaldırılır; diğer kod tanımları ve geçmiş kayıtlar korunur.",
                      )}
                      okText={t("Sil")}
                      cancelText={t("Vazgeç")}
                      onConfirm={() => remove(node.id)}
                    >
                      <Button
                        type="text"
                        size="small"
                        danger
                        disabled={pending}
                        aria-label={`${node.code} ${t("Sil")}`}
                        icon={<DeleteOutlined aria-hidden />}
                      />
                    </Popconfirm>
                  </div>
                </div>
              ))}
            </div>
            {query.hasNextPage && (
              <Button
                block
                type="text"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {t("Daha fazla yükle")}
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
function CatalogManager() {
  const t = useTranslation(),
    catalog = useFailureCatalog();
  const [selected, setSelected] = useState<(CatalogNode | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [linkIndex, setLinkIndex] = useState<number | null>(null);
  const [linkSearch, setLinkSearch] = useState("");
  const [linkId, setLinkId] = useState<number>();
  const linkOptions = useCodeOptions(
    faultCodeFields[linkIndex ?? 0].key,
    undefined,
    linkSearch,
    linkIndex !== null,
    false,
    {},
    true,
  );
  const prefix = (index: number): ChainContext =>
    Object.fromEntries(
      selected
        .slice(0, index)
        .flatMap((node, i) =>
          node ? [[faultCodeFields[i].key, node.code]] : [],
        ),
    );
  const [selectionRevision, setSelectionRevision] = useState(0);
  const clearAll = () => {
    setSelected([null, null, null, null]);
    setSelectionRevision((value) => value + 1);
  };
  const clearField = (index: number) =>
    setSelected((old) => old.map((value, i) => (i === index ? null : value)));
  const canManageChain = (index: number) =>
    selected.slice(0, index).every(Boolean);
  const filters = (index: number): ChainContext =>
    Object.fromEntries(
      selected.flatMap((node, i) =>
        node && i !== index ? [[faultCodeFields[i].key, node.code]] : [],
      ),
    );
  const [editor, setEditor] = useState<Editor | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState<string | null>(null),
    [form] = Form.useForm();
  async function apply(action: CatalogAction, revision?: number) {
    setPending(true);
    setError(null);
    try {
      const result = await mutateCatalog(action, revision);
      void message.success(t("Katalog güncellendi"));
      return result;
    } catch (reason) {
      const text = apiErrorMessage(
        reason,
        reason instanceof Error ? reason.message : t("İşlem başarısız"),
      );
      setError(text);
      if (
        (action.kind === "add" || action.kind === "edit") &&
        editor &&
        text.toLowerCase().includes("mapping")
      )
        form.setFields([{ name: "mappingCode", errors: [text] }]);
      return null;
    } finally {
      setPending(false);
    }
  }
  function openEditor(value: Editor) {
    setEditor({ ...value, revision: catalog.revision });
    form.setFieldsValue({
      code: value.node?.code ?? `${prefixes[value.index]}-`,
      mappingCode: value.node?.mappingCode ?? "",
      isActive:
        value.node?.active ??
        (value.index ? (selected[value.index - 1]?.active ?? true) : true),
      description: value.node?.description ?? "",
      descriptionEn: value.node?.descriptionEn ?? "",
    });
  }
  async function exportJson(copy: boolean) {
    setPending(true);
    try {
      const json = JSON.stringify(await exportCatalog(), null, 2);
      if (copy) {
        await navigator.clipboard.writeText(json);
        void message.success(t("JSON kopyalandı"));
      } else {
        const url = URL.createObjectURL(
            new Blob([json], { type: "application/json" }),
          ),
          a = document.createElement("a");
        a.href = url;
        a.download = `${brand.name}-Ariza-Kod-Katalogu.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (reason) {
      setError(apiErrorMessage(reason, t("İşlem başarısız")));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="catalog-admin-page">
      <PageHeader
        title={t("Arıza ve Çözüm Kodları")}
        crumbs={[
          { label: t("Ayarlar") },
          { label: t("Arıza ve Çözüm Kodları") },
        ]}
        actions={
          <Space wrap>
            <Tag
              className="catalog-admin-badge"
              icon={<LockOutlined aria-hidden />}
            >
              {t("Sadece Yönetici (Admin)")}
            </Tag>
            {selected.some(Boolean) && (
              <Button
                disabled={pending}
                icon={<ClearOutlined aria-hidden />}
                onClick={clearAll}
              >
                {t("Seçimi temizle")}
              </Button>
            )}
            <Popconfirm
              title={t("Varsayılan kataloğa dönülsün mü?")}
              description={t(
                "Özel kodlar seçimlerden kaldırılır; kayıtlı iş emirlerinin geçmişi korunur.",
              )}
              onConfirm={async () => {
                if (await apply({ kind: "reset" }))
                  setSelected([null, null, null, null]);
              }}
              okText={t("Sıfırla")}
              cancelText={t("Vazgeç")}
            >
              <Button loading={pending} icon={<ReloadOutlined aria-hidden />}>
                {t("Varsayılanlara Sıfırla")}
              </Button>
            </Popconfirm>
            <Button
              disabled={pending}
              icon={<CopyOutlined aria-hidden />}
              onClick={() => void exportJson(true)}
            >
              {t("JSON Kopyala")}
            </Button>
            <Button
              disabled={pending}
              type="primary"
              icon={<DownloadOutlined aria-hidden />}
              onClick={() => void exportJson(false)}
            >
              {t("JSON İndir")}
            </Button>
          </Space>
        }
      />
      <div className="catalog-intro">
        <p>
          {t(
            "Herhangi bir koddan başlayabilirsiniz. Diğer seçenekler seçimlerinize göre daralır.",
          )}
        </p>
        <div className="catalog-total">
          <CheckCircleOutlined aria-hidden />
          <strong>{catalog.revision || "—"}</strong>
          <span>{t("Katalog Sürümü")}</span>
        </div>
      </div>
      {catalog.storageError && (
        <Alert
          type="warning"
          showIcon
          title={t(
            "Tarayıcı önbelleği kullanılamıyor. Veriler sunucuda saklanmaya devam eder.",
          )}
        />
      )}
      {error && (
        <Alert
          closable
          onClose={() => setError(null)}
          type="error"
          showIcon
          title={error}
          style={{ marginBottom: 16 }}
        />
      )}
      <div
        className="catalog-columns"
        aria-label={t("Hiyerarşik kod yönetimi")}
      >
        {faultCodeFields.map((field, index) => (
          <CatalogColumn
            key={`${selectionRevision}-${field.key}`}
            index={index}
            context={filters(index)}
            canManageChain={canManageChain(index)}
            link={() => {
              if (!canManageChain(index)) return;
              setError(null);
              setLinkId(undefined);
              setLinkSearch("");
              setLinkIndex(index);
            }}
            unlink={async (node) => {
              if (!canManageChain(index)) return;
              if (
                await apply({
                  kind: "unlink",
                  field: field.key,
                  id: node.id,
                  context: prefix(index),
                })
              )
                clearField(index);
            }}
            parent={selected[index - 1] ?? null}
            chosen={selected[index]}
            pending={pending}
            edit={openEditor}
            clear={() => clearField(index)}
            select={(node) =>
              setSelected((old) =>
                old.map((value, i) =>
                  i === index ? (value?.id === node.id ? null : node) : value,
                ),
              )
            }
            toggle={async (node, active) => {
              const result = await apply({
                kind: "edit",
                field: field.key,
                id: node.id,
                isActive: active,
              });
              if (result?.node)
                setSelected((old) =>
                  old[index]?.id !== node.id
                    ? old
                    : old.map((value, i) =>
                        i === index ? result.node! : value,
                      ),
                );
            }}
            remove={async (id) => {
              if (await apply({ kind: "delete", field: field.key, id }))
                setSelected((old) =>
                  old.map((value, i) =>
                    i === index && value?.id === id ? null : value,
                  ),
                );
            }}
          />
        ))}
      </div>
      <Modal
        open={linkIndex !== null}
        title={t("Mevcut kodu zincire bağla")}
        confirmLoading={pending}
        okText={t("Bağla")}
        cancelText={t("Vazgeç")}
        okButtonProps={{ disabled: !linkId || linkOptions.isError }}
        onCancel={() => !pending && setLinkIndex(null)}
        onOk={async () => {
          if (linkIndex === null || !linkId || !canManageChain(linkIndex))
            return;
          if (
            await apply({
              kind: "link",
              field: faultCodeFields[linkIndex].key,
              id: linkId,
              context: prefix(linkIndex),
            })
          ) {
            clearField(linkIndex);
            setLinkIndex(null);
          }
        }}
      >
        <p>{Object.values(prefix(linkIndex ?? 0)).join(" → ")}</p>
        <Select
          disabled={pending}
          aria-label={t("Bağlanacak kod")}
          style={{ width: "100%" }}
          showSearch
          filterOption={false}
          onSearch={setLinkSearch}
          loading={linkOptions.isFetching}
          value={linkId}
          onChange={setLinkId}
          options={linkOptions.rows.map((n) => ({
            value: n.id,
            label: `${n.code} - ${n.description}`,
          }))}
        />
        {linkOptions.hasNextPage && (
          <Button onClick={() => void linkOptions.fetchNextPage()}>
            {t("Daha fazla yükle")}
          </Button>
        )}
        {error && <Alert type="error" showIcon title={error} />}
        {linkOptions.isError && (
          <Alert type="error" title={t("Kodlar yüklenemedi.")} />
        )}
      </Modal>
      <Modal
        open={!!editor}
        title={editor?.node ? t("Kodu Düzenle") : t("Yeni Kod Ekle")}
        okText={t("Kaydet")}
        cancelText={t("Vazgeç")}
        confirmLoading={pending}
        closable={!pending}
        keyboard={!pending}
        mask={{ closable: !pending }}
        onCancel={() => !pending && setEditor(null)}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          disabled={pending}
          onFinish={async (values: {
            code: string;
            description: string;
            descriptionEn?: string;
            mappingCode?: string | null;
            isActive?: boolean;
          }) => {
            if (!editor || (!editor.node && !canManageChain(editor.index)))
              return;
            const result = await apply(
              editor.node
                ? {
                    kind: "edit",
                    field: faultCodeFields[editor.index].key,
                    id: editor.node.id,
                    ...values,
                  }
                : {
                    kind: "add",
                    field: faultCodeFields[editor.index].key,
                    context: prefix(editor.index),
                    ...values,
                  },
              editor.revision,
            );
            if (result?.node) {
              setSelected((old) =>
                old.map((value, i) =>
                  i === editor.index ? result.node! : value,
                ),
              );
              setEditor(null);
            }
          }}
        >
          <Form.Item
            name="code"
            label={t("Kod Numarası")}
            rules={[
              { required: true },
              {
                pattern: new RegExp(
                  `^${prefixes[editor?.index ?? 0]}-[A-Z0-9]{2}$`,
                ),
                message: t("Önekten sonra 2 büyük harf veya rakam girin."),
              },
            ]}
            extra={
              editor?.node
                ? t("İş emirlerinde kullanılan kod numarası değiştirilemez.")
                : undefined
            }
          >
            <Input maxLength={6} />
          </Form.Item>
          <Form.Item
            name="mappingCode"
            label={t("Mapping Kodu")}
            rules={[{ max: 100 }]}
          >
            <Input
              maxLength={100}
              placeholder="OMS_ARZ_01"
              className="mapping-input"
              onBlur={() =>
                form.setFieldValue(
                  "mappingCode",
                  String(form.getFieldValue("mappingCode") ?? "")
                    .trim()
                    .toUpperCase(),
                )
              }
            />
          </Form.Item>
          <Form.Item
            name="isActive"
            label={t("Aktif Durum")}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Form.Item
            name="description"
            label={t("Açıklama")}
            rules={[{ required: true, whitespace: true }, { max: 240 }]}
          >
            <Input.TextArea rows={3} maxLength={240} />
          </Form.Item>
          <Form.Item
            name="descriptionEn"
            label={t("İngilizce Açıklama (İsteğe Bağlı)")}
            rules={[{ max: 240 }]}
          >
            <Input.TextArea rows={2} maxLength={240} />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
