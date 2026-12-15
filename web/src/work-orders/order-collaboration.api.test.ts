import { beforeEach, describe, it, expect, vi } from "vitest";
import {
  downloadAttachment,
  uploadAttachment,
} from "./order-collaboration.api";
const mock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../api/http", () => ({ http: { get: mock.get, post: mock.post } }));
beforeEach(() => vi.resetAllMocks());
describe("MWFM-63 dosya HTTP istemcisi", () => {
  it("multipart sınırını tarayıcı belirler, yükleme ilerlemesini iletir", async () => {
    const file = new File(["%PDF"], "test.pdf", { type: "application/pdf" });
    const signal = new AbortController().signal;
    const progress = vi.fn();
    mock.post.mockResolvedValue({ data: { id: 7 } });
    expect(await uploadAttachment(2, file, signal, progress)).toEqual({
      id: 7,
    });
    const [url, form, options] = mock.post.mock.calls[0];
    expect(url).toBe("/work-orders/2/attachments");
    expect(form).toBeInstanceOf(FormData);
    expect(form.get("file")).toBe(file);
    expect(options.headers["Content-Type"]).toBeUndefined();
    expect(options.signal).toBe(signal);
    options.onUploadProgress({ loaded: 45, total: 100 });
    expect(progress).toHaveBeenCalledWith(45);
  });
  it("korumalı dosyaları ortak token istemcisiyle blob olarak alır", async () => {
    const blob = new Blob(["%PDF"], { type: "application/pdf" });
    const signal = new AbortController().signal;
    mock.get.mockResolvedValue({ data: blob });
    expect(await downloadAttachment(2, 7, signal)).toBe(blob);
    expect(mock.get).toHaveBeenCalledWith(
      "/work-orders/2/attachments/7/download",
      { responseType: "blob", signal },
    );
  });
});
