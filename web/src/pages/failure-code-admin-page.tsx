import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Spin,
  Tag,
  Tooltip,
  message,
} from "antd";
import {
  CheckCircleOutlined,
  CopyOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
} from "@ant-design/icons";
import { useSession } from "../auth/use-session";
import { PageHeader } from "../components/page-header";
import { useLanguage, useTranslation } from "../i18n/language";
import { useFailureCatalog } from "../catalog/use-failure-catalog";
import {
  descendants,
  getCatalogStore,
  mutateCatalog,
} from "../catalog/failure-catalog-store";
import type { CatalogNode } from "../catalog/failure-catalog-store";
import { faultCodeFields, matchesFaultCode } from "../work-orders/fault-codes";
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
function CatalogManager() {
  const t = useTranslation(),
    language = useLanguage(),
    { account } = useSession(),
    catalog = useFailureCatalog();
  const [selected, setSelected] = useState<(string | null)[]>([
      null,
      null,
      null,
      null,
    ]),
    [search, setSearch] = useState(["", "", "", ""]),
    [editor, setEditor] = useState<Editor | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState<string | null>(null),
    [form] = Form.useForm();
  const active = catalog.nodes.filter((node) => node.active);
  const chain = selected.map((id, index) =>
    active.find(
      (node) => node.id === id && node.field === faultCodeFields[index].key,
    ),
  );
  const canSelect = (index: number) =>
    index === 0 || chain.slice(0, index).every(Boolean);
  const counts = faultCodeFields.map(
    (field) => active.filter((node) => node.field === field.key).length,
  );
  async function apply(action: Parameters<typeof mutateCatalog>[0]) {
    setPending(true);
    setError(null);
    try {
      await mutateCatalog(action, account.data!.role);
      void message.success(t("Katalog güncellendi"));
      return true;
    } catch (reason) {
      setError(
        apiErrorMessage(
          reason,
          reason instanceof Error ? reason.message : t("İşlem başarısız"),
        ),
      );
      return false;
    } finally {
      setPending(false);
    }
  }
  function download() {
    const blob = new Blob(
        [
          JSON.stringify(
            { exportedAt: new Date().toISOString(), ...catalog },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "Ekipera-Ariza-Kod-Katalogu.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function openEditor(value: Editor) {
    setEditor(value);
    form.setFieldsValue({
      code: value.node?.code ?? `${prefixes[value.index]}-`,
      description: value.node?.description ?? "",
      descriptionEn: value.node?.descriptionEn ?? "",
    });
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
              icon={<CopyOutlined aria-hidden />}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    JSON.stringify(catalog, null, 2),
                  );
                  void message.success(t("JSON kopyalandı"));
                } catch {
                  void message.error(
                    t("Kopyalanamadı. JSON indirebilirsiniz."),
                  );
                }
              }}
            >
              {t("JSON Kopyala")}
            </Button>
            <Button
              type="primary"
              icon={<DownloadOutlined aria-hidden />}
              onClick={download}
            >
              {t("JSON İndir")}
            </Button>
          </Space>
        }
      />
      <div className="catalog-intro">
        <div>
          <span className="section-kicker">{t("Operasyon sözlüğü")}</span>
          <h2>{t("Dört adımda tutarlı arıza sınıflandırması")}</h2>
          <p>
            {t(
              "Soldan sağa ilerleyin. Her sütun, seçtiğiniz üst koda bağlı kayıtları gösterir.",
            )}
          </p>
        </div>
        <div className="catalog-total">
          <CheckCircleOutlined aria-hidden />
          <strong>{active.length}</strong>
          <span>{t("Aktif kod")}</span>
        </div>
      </div>
      <div className="catalog-summary">
        {faultCodeFields.map((field, index) => (
          <div key={field.key}>
            <span>{prefixes[index]}</span>
            <strong>{counts[index]}</strong>
            <small>{t(field.label)}</small>
          </div>
        ))}
      </div>
      {getCatalogStore().hasStorageError() && (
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
        {faultCodeFields.map((field, index) => {
          const parent = index ? chain[index - 1] : null,
            enabled = canSelect(index),
            nodes = enabled
              ? active.filter(
                  (node) =>
                    node.field === field.key &&
                    node.parentId === (parent?.id ?? null),
                )
              : [];
          const visible = nodes.filter((node) =>
            matchesFaultCode(
              search[index],
              node.code +
                " " +
                (language === "en" ? node.descriptionEn : node.description),
            ),
          );
          return (
            <section
              className={"catalog-column" + (!enabled ? " inactive" : "")}
              key={field.key}
              aria-labelledby={`catalog-column-${index}`}
            >
              <header>
                <div>
                  <span className="catalog-step">{index + 1}</span>
                  <h3 id={`catalog-column-${index}`}>
                    {t(columnTitles[index])} <small>({prefixes[index]})</small>
                  </h3>
                </div>
                <Button
                  size="small"
                  type="text"
                  icon={<PlusOutlined aria-hidden />}
                  disabled={!enabled || pending}
                  onClick={() =>
                    openEditor({ index, parentId: parent?.id ?? null })
                  }
                >
                  {t("Ekle")}
                </Button>
              </header>
              <div className="catalog-parent">
                {parent ? (
                  <Tag>
                    {t("Bağlı")}: {parent.code}
                  </Tag>
                ) : index === 0 ? (
                  <span>{t("Ana kategoriler")}</span>
                ) : (
                  <span>{t("Üst kod seçilmedi")}</span>
                )}
                <span>{nodes.length}</span>
              </div>
              <Input.Search
                allowClear
                disabled={!enabled}
                placeholder={t("Kod veya açıklama ara")}
                aria-label={`${t(field.label)} ${t("Ara")}`}
                value={search[index]}
                onChange={(event) =>
                  setSearch((old) =>
                    old.map((value, i) =>
                      i === index ? event.target.value : value,
                    ),
                  )
                }
              />
              <div className="catalog-node-list">
                {!enabled ? (
                  <div className="catalog-column-empty">
                    <LockOutlined aria-hidden />
                    <p>{t("Soldaki sütundan bir kayıt seçiniz")}</p>
                  </div>
                ) : !visible.length ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t("Kayıt bulunamadı")}
                  />
                ) : (
                  visible.map((node) => {
                    const chosen = chain[index]?.id === node.id,
                      children = active.filter(
                        (child) => child.parentId === node.id,
                      ).length,
                      dependent =
                        descendants(catalog.nodes, node.id).filter(
                          (id) =>
                            catalog.nodes.find((x) => x.id === id)?.active,
                        ).length - 1;
                    return (
                      <div
                        key={node.id}
                        className={"catalog-node" + (chosen ? " selected" : "")}
                      >
                        <button
                          className="catalog-node-select"
                          aria-pressed={chosen}
                          onClick={() => {
                            setSelected((old) =>
                              old.map((value, i) =>
                                i < index
                                  ? value
                                  : i === index
                                    ? node.id
                                    : null,
                              ),
                            );
                            setSearch((old) =>
                              old.map((value, i) => (i > index ? "" : value)),
                            );
                          }}
                        >
                          <span className="catalog-node-code">{node.code}</span>
                          <span className="catalog-node-description">
                            {language === "en"
                              ? node.descriptionEn
                              : node.description}
                          </span>
                          {index < 3 && (
                            <span className="catalog-node-children">
                              {children} {t("Alt kod")}
                              <RightOutlined aria-hidden />
                            </span>
                          )}
                        </button>
                        <div className="catalog-node-actions">
                          <Tooltip title={t("Düzenle")}>
                            <Button
                              type="text"
                              size="small"
                              aria-label={`${node.code} ${t("Düzenle")}`}
                              disabled={pending}
                              icon={<EditOutlined aria-hidden />}
                              onClick={() =>
                                openEditor({
                                  index,
                                  node,
                                  parentId: node.parentId,
                                })
                              }
                            />
                          </Tooltip>
                          <Popconfirm
                            title={t("Kod silinsin mi?")}
                            description={
                              dependent
                                ? t(
                                    "{n} bağlı alt kod da seçimlerden kaldırılacak.",
                                    { n: dependent },
                                  )
                                : t(
                                    "Kod seçimlerden kaldırılır; geçmiş kayıtlar korunur.",
                                  )
                            }
                            okText={t("Sil")}
                            cancelText={t("Vazgeç")}
                            onConfirm={async () => {
                              if (await apply({ kind: "delete", id: node.id }))
                                setSelected((old) =>
                                  old.map((value, i) =>
                                    i >= index ? null : value,
                                  ),
                                );
                            }}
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
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
      <Modal
        open={!!editor}
        title={editor?.node ? t("Kodu Düzenle") : t("Yeni Kod Ekle")}
        okText={t("Kaydet")}
        cancelText={t("Vazgeç")}
        confirmLoading={pending}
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
          }) => {
            if (!editor) return;
            const result = await apply(
              editor.node
                ? { kind: "edit", id: editor.node.id, ...values }
                : {
                    kind: "add",
                    field: faultCodeFields[editor.index].key,
                    parentId: editor.parentId,
                    ...values,
                  },
            );
            if (result) {
              setSelected((old) =>
                old.map((value, i) =>
                  i === editor.index
                    ? values.code.trim().toUpperCase()
                    : i > editor.index
                      ? null
                      : value,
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
