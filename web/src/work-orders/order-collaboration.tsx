import "./order-collaboration.css";
import { useEffect, useState } from "react";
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
  DownloadOutlined,
  FilePdfOutlined,
  InboxOutlined,
  PaperClipOutlined,
  CommentOutlined,
} from "@ant-design/icons";
import { isCancel } from "axios";
import { apiErrorMessage } from "../api/http";
import { useSession } from "../auth/use-session";
import { useTranslation } from "../i18n/language";
import { attachmentRejection, canChangeComment } from "./collaboration-policy";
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
function relativeTime(value: string, now: number, t: Translator) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
  if (minutes < 1) return t("Az önce");
  if (minutes < 60) return t("{count} dk önce", { count: minutes });
  if (minutes < 1440)
    return t("{count} sa önce", { count: Math.floor(minutes / 60) });
  return t("{count} gün önce", { count: Math.floor(minutes / 1440) });
}
export function OrderCollaboration({ id }: { id: number }) {
  const t = useTranslation();
  const { account } = useSession();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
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
  return (
    <section
      className="order-collaboration"
      aria-label={t("İş emri yazışmaları ve dosyaları")}
    >
      <Tabs
        items={[
          {
            key: "comments",
            label: (
              <span>
                <CommentOutlined /> {t("Yorumlar")} (
                {comments.data?.total ?? "…"})
              </span>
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
                      comments.data.data.map((comment) => (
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
                      ))
                    ) : (
                      <Empty description={t("Henüz yorum bulunmuyor")} />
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
                      placeholder={t("İş emrine yorum yazın…")}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      maxLength={2000}
                      showCount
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
                      <small>
                        {t("Ctrl+Enter ile gönder · En fazla 2.000 karakter")}
                      </small>
                      <Button
                        type="primary"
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
              <span>
                <PaperClipOutlined /> {t("Ekler")} (
                {attachments.data?.length ?? "…"})
              </span>
            ),
            children: (
              <div className="collaboration-panel">
                {writable && (
                  <Upload.Dragger
                    name="file"
                    accept="image/jpeg,image/png,application/pdf"
                    multiple
                    showUploadList={{ showRemoveIcon: false }}
                    beforeUpload={(file) => {
                      const reason = attachmentRejection(file);
                      if (reason) {
                        void message.warning(
                          reason === "size"
                            ? t("Dosya en fazla 5 MB olabilir")
                            : t("Desteklenmeyen dosya türü"),
                        );
                        return Upload.LIST_IGNORE;
                      }
                      if ((attachments.data?.length ?? 0) >= 10) {
                        void message.warning(
                          t("Bir iş emrine en fazla 10 dosya eklenebilir"),
                        );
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
                    <p className="ant-upload-drag-icon">
                      <InboxOutlined />
                    </p>
                    <p>{t("Dosyaları buraya sürükleyin veya seçin")}</p>
                    <p className="ant-upload-hint">
                      {t(
                        "JPEG, PNG ve PDF · Dosya başına 5 MB · En fazla 10 ek",
                      )}
                    </p>
                  </Upload.Dragger>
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
                  <Empty description={t("Henüz ek bulunmuyor")} />
                )}
              </div>
            ),
          },
        ]}
      />
    </section>
  );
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
  return (
    <article className="comment-row">
      <Avatar style={{ background: "#e3eeeb", color: "#134e4a" }}>
        {comment.authorName.slice(0, 2).toLocaleUpperCase("tr")}
      </Avatar>
      <div className="comment-content">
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
              <Button onClick={() => setEditing(false)}>{t("Vazgeç")}</Button>
            </Space>
          </Space>
        ) : (
          <p className="comment-body">{comment.body}</p>
        )}
        {allowed && !editing && (
          <Space>
            <Button
              size="small"
              type="link"
              onClick={() => {
                setDraft(comment.body);
                setEditing(true);
                update.reset();
              }}
            >
              {t("Düzenle")}
            </Button>
            <Popconfirm
              title={t("Yorum silinsin mi?")}
              onConfirm={() => remove.mutateAsync()}
              okText={t("Sil")}
              cancelText={t("Vazgeç")}
            >
              <Button
                size="small"
                type="link"
                danger
                loading={remove.isPending}
              >
                {t("Sil")}
              </Button>
            </Popconfirm>
          </Space>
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
              width="100%"
              height={128}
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
      <strong className="attachment-name" title={file.originalName}>
        {file.originalName}
      </strong>
      <small>
        {(file.sizeBytes / 1024).toFixed(1)} KB ·{" "}
        {new Date(file.createdAt).toLocaleDateString()}
      </small>
      <Space>
        <Button
          size="small"
          icon={<DownloadOutlined />}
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
            <Button size="small" danger loading={remove.isPending}>
              {t("Sil")}
            </Button>
          </Popconfirm>
        )}
      </Space>
      {(remove.isError || download.isError) && (
        <Alert
          type="error"
          title={apiErrorMessage(remove.error ?? download.error)}
        />
      )}
    </article>
  );
}
