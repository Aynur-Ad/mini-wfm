import { describe, it, expect } from "vitest";
import { attachmentRejection, canChangeComment } from "./collaboration-policy";
import type { OrderComment } from "./order-collaboration.api";
const comment = {
  authorId: 1,
  createdAt: "2026-12-14T10:00:00Z",
} as OrderComment;
describe("yorum ve ek ekranı kuralları", () => {
  it("15 dakika sınırı dahil, sonrası gizli", () => {
    const account = { id: 1, username: "author", role: "PLANNER" as const };
    expect(
      canChangeComment(account, comment, Date.parse("2026-12-14T10:15:00Z")),
    ).toBe(true);
    expect(
      canChangeComment(account, comment, Date.parse("2026-12-14T10:15:01Z")),
    ).toBe(false);
    expect(
      canChangeComment(
        { ...account, id: 2 },
        comment,
        Date.parse(comment.createdAt),
      ),
    ).toBe(false);
    expect(
      canChangeComment(
        { ...account, role: "VIEWER" },
        comment,
        Date.parse(comment.createdAt),
      ),
    ).toBe(false);
  });
  it("5 MB sınır dahil, desteklenmeyen tür reddedilir", () => {
    expect(
      attachmentRejection({ size: 5242880, type: "application/pdf" }),
    ).toBeNull();
    expect(attachmentRejection({ size: 5242881, type: "image/jpeg" })).toBe(
      "size",
    );
    expect(
      attachmentRejection({ size: 2, type: "application/x-msdownload" }),
    ).toBe("type");
  });
});
