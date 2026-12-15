import type { Account } from "../auth/use-session";
import type { OrderComment } from "./order-collaboration.api";
export function canChangeComment(
  account: Account | undefined,
  comment: OrderComment,
  now: number,
) {
  return Boolean(
    account &&
    account.role !== "VIEWER" &&
    account.id === comment.authorId &&
    now - Date.parse(comment.createdAt) <= 15 * 60 * 1000,
  );
}
export function attachmentRejection(
  file: Pick<File, "name" | "size" | "type">,
): "size" | "type" | null {
  if (file.size > 5 * 1024 * 1024) return "size";
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  const supported: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    pdf: "application/pdf",
  };
  if (!extension || !Object.hasOwn(supported, extension)) return "type";
  // Empty/generic MIME is common on some operating systems. The API still checks the actual bytes.
  const mime = file.type.trim().toLowerCase();
  if (
    mime &&
    mime !== "application/octet-stream" &&
    mime !== supported[extension]
  )
    return "type";
  return null;
}

export function canDeleteComment(
  account: Account | undefined,
  comment: OrderComment,
  now: number,
) {
  return Boolean(
    account?.role === "ADMIN" || canChangeComment(account, comment, now),
  );
}
