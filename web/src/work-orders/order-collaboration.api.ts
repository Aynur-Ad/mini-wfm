import { http } from "../api/http";
export interface OrderComment {
  id: number;
  workOrderId: number;
  authorId: number;
  authorName: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
}
export interface CommentPage {
  data: OrderComment[];
  total: number;
  page: number;
  limit: number;
}
export interface OrderAttachment {
  id: number;
  workOrderId: number;
  uploadedById: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}
export const commentsKey = (id: number) => ["work-order-comments", id];
export const attachmentsKey = (id: number) => ["work-order-attachments", id];
export async function getComments(
  id: number,
  page: number,
  signal?: AbortSignal,
) {
  return (
    await http.get<CommentPage>(`/work-orders/${id}/comments`, {
      params: { page, limit: 20 },
      signal,
    })
  ).data;
}
export async function createComment(id: number, body: string) {
  return (
    await http.post<OrderComment>(`/work-orders/${id}/comments`, { body })
  ).data;
}
export async function updateComment(
  id: number,
  commentId: number,
  body: string,
) {
  return (
    await http.patch<OrderComment>(`/work-orders/${id}/comments/${commentId}`, {
      body,
    })
  ).data;
}
export async function deleteComment(id: number, commentId: number) {
  await http.delete(`/work-orders/${id}/comments/${commentId}`);
}
export async function getAttachments(id: number, signal?: AbortSignal) {
  return (
    await http.get<OrderAttachment[]>(`/work-orders/${id}/attachments`, {
      signal,
    })
  ).data;
}
export async function uploadAttachment(
  id: number,
  file: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
) {
  const body = new FormData();
  body.append("file", file);
  return (
    await http.post<OrderAttachment>(`/work-orders/${id}/attachments`, body, {
      headers: { "Content-Type": undefined },
      signal,
      onUploadProgress: (e) => {
        if (e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    })
  ).data;
}
export async function downloadAttachment(
  id: number,
  attachmentId: number,
  signal?: AbortSignal,
) {
  return (
    await http.get<Blob>(
      `/work-orders/${id}/attachments/${attachmentId}/download`,
      { responseType: "blob", signal },
    )
  ).data;
}
export async function deleteAttachment(id: number, attachmentId: number) {
  await http.delete(`/work-orders/${id}/attachments/${attachmentId}`);
}
