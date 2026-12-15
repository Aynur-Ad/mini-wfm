import { describe, it, expect } from "vitest";
import {
  attachmentRejection,
  canChangeComment,
  canDeleteComment,
} from "./collaboration-policy";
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
      attachmentRejection({
        name: "file.pdf",
        size: 5242880,
        type: "application/pdf",
      }),
    ).toBeNull();
    expect(
      attachmentRejection({
        name: "file.jpg",
        size: 5242881,
        type: "image/jpeg",
      }),
    ).toBe("size");
    expect(
      attachmentRejection({
        name: "file.exe",
        size: 2,
        type: "application/x-msdownload",
      }),
    ).toBe("type");
  });
});

it.each([
  "xls",
  "xlsx",
  "txt",
  "csv",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "gif",
  "webp",
  "svg",
  "zip",
  "rar",
  "7z",
  "exe",
  "js",
  "html",
  "mp4",
  "mp3",
  "heic",
  "bat",
  "ps1",
  "unknown",
])(
  "rejects every non-allowlisted extension, including a misleading MIME: %s",
  (ext) => {
    expect(
      attachmentRejection({ name: `file.${ext}`, type: "image/png", size: 1 }),
    ).toBe("type");
  },
);
it.each(["file", "file.", ".env", "image.png.exe"])(
  "rejects absent or disguised extensions: %s",
  (name) => {
    expect(attachmentRejection({ name, type: "image/png", size: 1 })).toBe(
      "type",
    );
  },
);
it.each([
  ["A.JPG", "image/jpeg"],
  ["A.JPEG", "image/jpeg"],
  ["A.PNG", "image/png"],
  ["A.PDF", "application/pdf"],
  ["A.pdf", ""],
  ["A.png", "application/octet-stream"],
])("accepts supported files with a usable or missing MIME: %s", (name, type) =>
  expect(attachmentRejection({ name, type, size: 10 })).toBeNull(),
);
it("rejects inconsistent reported types", () =>
  expect(
    attachmentRejection({ name: "file.png", type: "image/gif", size: 1 }),
  ).toBe("type"));

it("admin deletes any comment without changing author edit permissions", () => {
  const old = { ...comment, authorId: 2, createdAt: "2020-01-01T00:00:00Z" },
    admin = { id: 1, username: "admin", role: "ADMIN" as const },
    now = Date.parse("2026-12-15");
  expect(canDeleteComment(admin, old, now)).toBe(true);
  expect(canChangeComment(admin, old, now)).toBe(false);
  expect(canDeleteComment({ ...admin, role: "VIEWER" }, old, now)).toBe(false);
  expect(canDeleteComment({ ...admin, role: "PLANNER" }, old, now)).toBe(false);
  expect(
    canDeleteComment(
      { ...admin, role: "PLANNER" },
      comment,
      Date.parse(comment.createdAt) + 900000,
    ),
  ).toBe(true);
  expect(
    canDeleteComment(
      { ...admin, role: "PLANNER" },
      comment,
      Date.parse(comment.createdAt) + 900001,
    ),
  ).toBe(false);
});
