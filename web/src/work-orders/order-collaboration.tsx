import "./order-collaboration.css";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Avatar,
  Button,
  Empty,
  Image,
  Input,
  Pagination,
  Popconfirm,
  Space,
  Spin,
  Tabs,
  Upload,
  message,
} from "antd";
import {
  HistoryOutlined,
  EnvironmentOutlined,
  FileTextOutlined,
  ToolOutlined,
  DownloadOutlined,
  FilePdfOutlined,
  InboxOutlined,
  PaperClipOutlined,
  CommentOutlined,
  EditOutlined,
  DeleteOutlined,
  SendOutlined,
  EyeOutlined,
} from "@ant-design/icons";
import { isCancel } from "axios";
import { apiErrorMessage } from "../api/http";
import { useSession } from "../auth/use-session";
import { useTranslation } from "../i18n/language";
import {
  attachmentRejection,
  canChangeComment,
  canDeleteComment,
} from "./collaboration-policy";
import {
  attachmentsKey,
  commentsKey,
  createComment,
  deleteAttachment,
  deleteComment,
  downloadAttachment,
  getAttachments,
  getComments,
  updateComment,
  uploadAttachment,
} from "./order-collaboration.api";
import type { OrderAttachment, OrderComment } from "./order-collaboration.api";
import type { Account } from "../auth/use-session";
import type { Translator } from "../i18n/messages";
function CollaborationTab({
  icon,
  label,
  count,
}: {
  icon: ReactNode;
  label: string;
  count: number | undefined;
}) {
  return (
    <span className="collaboration-tab">
      <span aria-hidden="true" className="collaboration-tab-icon">
        {icon}
      </span>
      <span>{label}</span>
      <span className="collaboration-tab-count" aria-hidden="true">
        {count ?? "…"}
      </span>
      <span className="collaboration-sr-only">{` (${count ?? "…"})`}</span>
    </span>
  );
}
function relativeTime(value: string, now: number, t: Translator) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
  if (minutes < 1) return t("Az önce");
  if (minutes < 60) return t("{count} dk önce", { count: minutes });
  if (minutes < 1440)
    return t("{count} sa önce", { count: Math.floor(minutes / 60) });
  return t("{count} gün önce", { count: Math.floor(minutes / 1440) });
}
function useCollaborationTabs(id: number, commentsVisible: boolean) {
  const t = useTranslation();
  const [messageApi, messageContextHolder] = message.useMessage();
  const { account } = useSession();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!commentsVisible) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [commentsVisible]);
  const comments = useQuery({
    queryKey: [...commentsKey(id), page],
    queryFn: ({ signal }) => getComments(id, page, signal),
  });
  const attachments = useQuery({
    queryKey: attachmentsKey(id),
    queryFn: ({ signal }) => getAttachments(id, signal),
  });
  const refreshComments = () =>
    client.invalidateQueries({ queryKey: commentsKey(id) });
  const refreshAttachments = () =>
    client.invalidateQueries({ queryKey: attachmentsKey(id) });
  const create = useMutation({
    mutationFn: () => createComment(id, body.trim()),
    onSuccess: async () => {
      setBody("");
      if (comments.data) setPage(Math.ceil((comments.data.total + 1) / 20));
      await refreshComments();
    },
  });
  const writable =
    account.data?.role === "ADMIN" || account.data?.role === "PLANNER";
  return {
    messageContextHolder,
    items: [
      {
        key: "comments",
        label: (
          <CollaborationTab
            icon={<CommentOutlined />}
            label={t("Yorumlar")}
            count={comments.data?.total}
          />
        ),
        children: (
          <div className="collaboration-panel">
            {comments.isPending ? (
              <Spin />
            ) : comments.isError ? (
              <Alert
                type="error"
                title={apiErrorMessage(comments.error)}
                action={
                  <Button onClick={() => void comments.refetch()}>
                    {t("Yenile")}
                  </Button>
                }
              />
            ) : (
              <>
                {comments.data.data.length ? (
                  <div className="comment-list" role="list">
                    {comments.data.data.map((comment) => (
                      <CommentRow
                        key={comment.id}
                        id={id}
                        comment={comment}
                        account={account.data}
                        now={now}
                        onSaved={async (deleted = false) => {
                          if (
                            deleted &&
                            comments.data.data.length === 1 &&
                            page > 1
                          )
                            setPage(page - 1);
                          await refreshComments();
                        }}
                      />
                    ))}
                  </div>
                ) : (
                  <Empty
                    className="collaboration-empty"
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={t("Henüz yorum bulunmuyor")}
                  />
                )}
                <Pagination
                  current={page}
                  pageSize={20}
                  total={comments.data.total}
                  hideOnSinglePage
                  showSizeChanger={false}
                  onChange={setPage}
                />
              </>
            )}
            {writable && (
              <div className="comment-compose">
                <Input.TextArea
                  aria-label={t("Yeni yorum")}
                  aria-describedby={`comment-character-count-${id}`}
                  placeholder={t("İş emrine yorum yazın…")}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={2000}
                  variant="borderless"
                  autoSize={{ minRows: 3, maxRows: 8 }}
                  disabled={create.isPending}
                  onKeyDown={(e) => {
                    if (
                      e.ctrlKey &&
                      e.key === "Enter" &&
                      body.trim() &&
                      !create.isPending
                    ) {
                      e.preventDefault();
                      create.mutate();
                    }
                  }}
                />
                <div className="comment-compose-actions">
                  <div className="comment-compose-hints">
                    <small>
                      {t("Ctrl+Enter ile gönder · En fazla 2.000 karakter")}
                    </small>
                    <span
                      className="comment-character-count"
                      id={`comment-character-count-${id}`}
                    >
                      {body.length} / 2000
                    </span>
                  </div>
                  <Button
                    type="primary"
                    icon={<SendOutlined aria-hidden />}
                    disabled={!body.trim()}
                    loading={create.isPending}
                    onClick={() => create.mutate()}
                  >
                    {t("Yorum gönder")}
                  </Button>
                </div>
                {create.isError && (
                  <Alert
                    type="error"
                    showIcon
                    title={apiErrorMessage(create.error)}
                  />
                )}
              </div>
            )}
          </div>
        ),
      },
      {
        key: "attachments",
        label: (
          <CollaborationTab
            icon={<PaperClipOutlined />}
            label={t("Ekler")}
            count={attachments.data?.length}
          />
        ),
        children: (
          <div className="collaboration-panel">
            {writable && (
              <Upload.Dragger
                className="attachment-uploader"
                name="file"
                accept={{
                  format:
                    "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf",
                  filter: "native",
                }}
                multiple
                showUploadList={{ showRemoveIcon: false }}
                beforeUpload={(file, files) => {
                  let remaining = Math.max(
                    0,
                    10 - (attachments.data?.length ?? 0),
                  );
                  const rejected = files.flatMap((candidate) => {
                    const reason = attachmentRejection(candidate);
                    let explanation: string | undefined;
                    if (reason)
                      explanation =
                        reason === "size"
                          ? t("Dosya en fazla 5 MB olabilir")
                          : t("Desteklenmeyen dosya türü");
                    else if (remaining > 0) remaining--;
                    else
                      explanation = t(
                        "Bir iş emrine en fazla 10 dosya eklenebilir",
                      );
                    return explanation
                      ? [
                          {
                            uid: candidate.uid,
                            text: `${candidate.name}: ${explanation}`,
                          },
                        ]
                      : [];
                  });
                  setUploadErrors(rejected.map((item) => item.text));
                  const failure = rejected.find(
                    (item) => item.uid === file.uid,
                  );
                  if (failure) {
                    if (failure === rejected[0])
                      void messageApi.warning(failure.text);
                    return Upload.LIST_IGNORE;
                  }
                  return true;
                }}
                customRequest={(options) => {
                  const controller = new AbortController();
                  void uploadAttachment(
                    id,
                    options.file as File,
                    controller.signal,
                    (percent) => options.onProgress?.({ percent }),
                  )
                    .then(async (result) => {
                      options.onSuccess?.(result);
                      await refreshAttachments();
                    })
                    .catch((error) => {
                      if (!isCancel(error)) {
                        setUploadErrors((current) => [
                          ...current,
                          `${(options.file as File).name}: ${apiErrorMessage(error)}`,
                        ]);
                        options.onError?.(
                          error instanceof Error
                            ? error
                            : new Error(apiErrorMessage(error)),
                        );
                      }
                    });
                  return { abort: () => controller.abort() };
                }}
              >
                <div className="attachment-drop-content">
                  <span className="attachment-drop-icon" aria-hidden="true">
                    <InboxOutlined />
                  </span>
                  <div className="attachment-drop-copy">
                    <strong>
                      {t("Dosyaları buraya sürükleyin veya seçin")}
                    </strong>
                    <small>
                      {t(
                        "JPEG, PNG ve PDF · Dosya başına 5 MB · En fazla 10 ek",
                      )}
                    </small>
                  </div>
                </div>
              </Upload.Dragger>
            )}
            {writable && uploadErrors.length > 0 && (
              <Alert
                type="warning"
                showIcon
                style={{ overflowWrap: "anywhere" }}
                closable
                onClose={() => setUploadErrors([])}
                title={uploadErrors[0]}
                description={
                  uploadErrors.length > 1 ? (
                    <ul
                      style={{
                        margin: 0,
                        paddingInlineStart: 18,
                        maxHeight: 160,
                        overflowY: "auto",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {uploadErrors.slice(1).map((error, index) => (
                        <li key={index}>{error}</li>
                      ))}
                    </ul>
                  ) : undefined
                }
              />
            )}
            {attachments.isPending ? (
              <Spin />
            ) : attachments.isError ? (
              <Alert
                type="error"
                title={apiErrorMessage(attachments.error)}
                action={
                  <Button onClick={() => void attachments.refetch()}>
                    {t("Yenile")}
                  </Button>
                }
              />
            ) : attachments.data.length ? (
              <div className="attachment-grid">
                {attachments.data.map((file) => (
                  <AttachmentCard
                    key={file.id}
                    id={id}
                    file={file}
                    account={account.data}
                    onSaved={refreshAttachments}
                  />
                ))}
              </div>
            ) : (
              <Empty
                className="collaboration-empty"
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t("Henüz ek bulunmuyor")}
              />
            )}
          </div>
        ),
      },
    ],
  };
}
function CommentRow({
  id,
  comment,
  account,
  now,
  onSaved,
}: {
  id: number;
  comment: OrderComment;
  account: Account | undefined;
  now: number;
  onSaved: (deleted?: boolean) => Promise<void>;
}) {
  const t = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const update = useMutation({
    mutationFn: () => updateComment(id, comment.id, draft.trim()),
    onSuccess: async () => {
      setEditing(false);
      await onSaved();
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteComment(id, comment.id),
    onSuccess: () => onSaved(true),
  });
  const allowed = canChangeComment(account, comment, now);
  const deletable = canDeleteComment(account, comment, now);
  return (
    <article className="comment-row" role="listitem">
      <Avatar className="comment-avatar">
        {comment.authorName.slice(0, 2).toLocaleUpperCase("tr")}
      </Avatar>
      <div className="comment-content">
        <div className="comment-heading">
          {" "}
          <div className="comment-meta">
            <strong>{comment.authorName}</strong>
            <time
              dateTime={comment.createdAt}
              title={new Date(comment.createdAt).toLocaleString()}
            >
              {relativeTime(comment.createdAt, now, t)}
            </time>
            {comment.edited && <small>{t("(düzenlendi)")}</small>}
          </div>
          {(allowed || deletable) && !editing && (
            <Space size={2} className="comment-row-actions">
              {allowed && (
                <Button
                  size="small"
                  type="text"
                  icon={<EditOutlined aria-hidden />}
                  onClick={() => {
                    setDraft(comment.body);
                    setEditing(true);
                    update.reset();
                  }}
                >
                  {t("Düzenle")}
                </Button>
              )}
              {deletable && (
                <Popconfirm
                  title={t("Yorum silinsin mi?")}
                  onConfirm={() => remove.mutateAsync()}
                  okText={t("Sil")}
                  cancelText={t("Vazgeç")}
                >
                  <Button
                    size="small"
                    type="text"
                    danger
                    icon={<DeleteOutlined aria-hidden />}
                    loading={remove.isPending}
                  >
                    {t("Sil")}
                  </Button>
                </Popconfirm>
              )}
            </Space>
          )}
        </div>
        {editing ? (
          <Space orientation="vertical" style={{ width: "100%" }}>
            <Input.TextArea
              aria-label={t("Yorumu düzenle")}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              autoSize={{ minRows: 2, maxRows: 8 }}
            />
            <Space>
              <Button
                type="primary"
                disabled={!draft.trim()}
                loading={update.isPending}
                onClick={() => update.mutate()}
              >
                {t("Kaydet")}
              </Button>
              <Button
                disabled={update.isPending}
                onClick={() => setEditing(false)}
              >
                {t("Vazgeç")}
              </Button>
            </Space>
          </Space>
        ) : (
          <p className="comment-body">{comment.body}</p>
        )}
        {(update.isError || remove.isError) && (
          <Alert
            type="error"
            title={apiErrorMessage(update.error ?? remove.error)}
            showIcon
          />
        )}
      </div>
    </article>
  );
}
function AttachmentCard({
  id,
  file,
  account,
  onSaved,
}: {
  id: number;
  file: OrderAttachment;
  account: Account | undefined;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslation();
  const [preview, setPreview] = useState("");
  const [previewError, setPreviewError] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const image = file.mimeType === "image/jpeg" || file.mimeType === "image/png";
  useEffect(() => {
    if (!image) return;
    const controller = new AbortController();
    let url = "";
    let active = true;
    void downloadAttachment(id, file.id, controller.signal)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      })
      .catch((error) => {
        if (active && !isCancel(error)) setPreviewError(true);
      });
    return () => {
      active = false;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, file.id, image]);
  const download = useMutation({
    mutationFn: async () => {
      const blob = await downloadAttachment(id, file.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.originalName;
      document.body.append(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteAttachment(id, file.id),
    onSuccess: onSaved,
  });
  const canDelete = Boolean(
    account &&
    account.role !== "VIEWER" &&
    (account.id === file.uploadedById || account.role === "ADMIN"),
  );
  return (
    <article className="attachment-card">
      <div className="attachment-preview">
        {image ? (
          preview ? (
            <Image
              src={preview}
              alt={file.originalName}
              width={64}
              height={64}
              preview={{ open: previewOpen, onOpenChange: setPreviewOpen }}
            />
          ) : previewError ? (
            <span>{t("Önizleme yüklenemedi")}</span>
          ) : (
            <Spin />
          )
        ) : (
          <FilePdfOutlined aria-label="PDF" />
        )}
      </div>
      <div className="attachment-details">
        <strong className="attachment-name" title={file.originalName}>
          {file.originalName}
        </strong>
        <div className="attachment-meta">
          <span className="attachment-type">
            {file.mimeType === "application/pdf"
              ? "PDF"
              : file.mimeType === "image/png"
                ? "PNG"
                : "JPEG"}
          </span>
          <span>{(file.sizeBytes / 1024).toFixed(1)} KB</span>
          <time dateTime={file.createdAt}>
            {new Date(file.createdAt).toLocaleDateString()}
          </time>
        </div>
        <Space size={4} className="attachment-actions">
          {image && (
            <Button
              size="small"
              type="text"
              icon={<EyeOutlined aria-hidden />}
              disabled={!preview}
              onClick={() => setPreviewOpen(true)}
            >
              {t("Önizle")}
            </Button>
          )}
          <Button
            size="small"
            type="text"
            icon={<DownloadOutlined aria-hidden />}
            loading={download.isPending}
            onClick={() => download.mutate()}
          >
            {t("İndir")}
          </Button>
          {canDelete && (
            <Popconfirm
              title={t("Ek silinsin mi?")}
              onConfirm={() => remove.mutateAsync()}
              okText={t("Sil")}
              cancelText={t("Vazgeç")}
            >
              <Button
                size="small"
                type="text"
                danger
                icon={<DeleteOutlined aria-hidden />}
                loading={remove.isPending}
              >
                {t("Sil")}
              </Button>
            </Popconfirm>
          )}
        </Space>
      </div>
      {(remove.isError || download.isError) && (
        <Alert
          type="error"
          title={apiErrorMessage(remove.error ?? download.error)}
        />
      )}
    </article>
  );
}

export function OrderSections({
  id,
  active,
  selectTab,
  overview,
  location,
  materials,
  history,
}: {
  id: number;
  active: string;
  selectTab: (key: string) => void;
  overview: React.ReactNode;
  location: React.ReactNode;
  materials: React.ReactNode;
  history: React.ReactNode;
}) {
  const t = useTranslation();
  const { items, messageContextHolder } = useCollaborationTabs(
    id,
    active === "comments",
  );
  return (
    <section
      className="order-collaboration order-sections"
      aria-label={t("İş emri detayı")}
    >
      {messageContextHolder}
      <Tabs
        activeKey={active}
        onChange={selectTab}
        tabBarGutter={0}
        items={[
          {
            key: "overview",
            icon: <FileTextOutlined aria-hidden />,
            label: t("Genel bakış"),
            children: overview,
          },
          {
            key: "location",
            icon: <EnvironmentOutlined aria-hidden />,
            label: t("Konum"),
            children: location,
          },
          ...items,
          {
            key: "materials",
            icon: <ToolOutlined aria-hidden />,
            label: t("Malzemeler"),
            children: materials,
          },
          {
            key: "history",
            icon: <HistoryOutlined aria-hidden />,
            label: t("Durum geçmişi"),
            children: history,
          },
        ]}
      />
    </section>
  );
}
