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
  file: Pick<File, "size" | "type">,
): "size" | "type" | null {
  if (file.size > 5 * 1024 * 1024) return "size";
  if (!["image/jpeg", "image/png", "application/pdf"].includes(file.type))
    return "type";
  return null;
}
