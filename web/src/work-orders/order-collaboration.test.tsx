import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { AxiosError } from "axios";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { OrderCollaboration } from "./order-collaboration";
const mock = vi.hoisted(() => ({
  role: "PLANNER",
  comments: vi.fn(),
  attachments: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("../auth/use-session", () => ({
  useSession: () => ({
    account: { data: { id: 1, username: "planner", role: mock.role } },
  }),
}));
vi.mock("./order-collaboration.api", async (original) => ({
  ...(await original<typeof import("./order-collaboration.api")>()),
  getComments: mock.comments,
  getAttachments: mock.attachments,
  createComment: mock.create,
  updateComment: mock.update,
  deleteComment: mock.remove,
  downloadAttachment: mock.download,
  uploadAttachment: mock.upload,
}));
function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <OrderCollaboration id={2} />
      </ConfigProvider>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  mock.role = "PLANNER";
  mock.comments.mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 });
  mock.attachments.mockResolvedValue([]);
  mock.create.mockResolvedValue({});
  mock.download.mockResolvedValue(new Blob(["image"], { type: "image/png" }));
  Object.defineProperty(URL, "createObjectURL", {
    value: vi.fn(() => "blob:preview"),
    configurable: true,
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    value: vi.fn(),
    configurable: true,
  });
});
afterEach(() => vi.useRealTimers());
describe("MWFM-63 yorum ve ek ekranları", () => {
  it("sekme sayaçları ve Ctrl+Enter ile kırpılmış yorum", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("tab", { name: /Yorumlar \(0\)/ });
    await user.type(
      screen.getByRole("textbox", { name: "Yeni yorum" }),
      "  kontrol edildi  ",
    );
    await user.keyboard("{Control>}{Enter}{/Control}");
    await waitFor(() =>
      expect(mock.create).toHaveBeenCalledWith(2, "kontrol edildi"),
    );
    await waitFor(() =>
      expect(
        (
          screen.getByRole("textbox", {
            name: "Yeni yorum",
          }) as HTMLTextAreaElement
        ).value,
      ).toBe(""),
    );
  });
  it("viewer yorum ve yükleme kontrollerini görmez", async () => {
    mock.role = "VIEWER";
    const user = userEvent.setup();
    show();
    await screen.findByRole("tab", { name: /Yorumlar \(0\)/ });
    expect(screen.queryByRole("textbox", { name: "Yeni yorum" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    expect(
      screen.queryByText("Dosyaları buraya sürükleyin veya seçin"),
    ).toBeNull();
  });
  it("409 mesajı görünür, düzenleme metni korunur", async () => {
    const user = userEvent.setup();
    mock.comments.mockResolvedValue({
      data: [
        {
          id: 7,
          authorId: 1,
          authorName: "planner",
          body: "eski",
          createdAt: new Date().toISOString(),
          edited: true,
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
    });
    mock.update.mockRejectedValue(
      Object.assign(new AxiosError("409"), {
        response: {
          status: 409,
          data: {
            message:
              "Yorumlar yalnızca ilk 15 dakika içinde düzenlenebilir veya silinebilir",
          },
        },
      }),
    );
    show();
    await user.click(await screen.findByRole("button", { name: "Düzenle" }));
    const field = screen.getByRole("textbox", { name: "Yorumu düzenle" });
    await user.clear(field);
    await user.type(field, "yeni");
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(
      await screen.findByText(
        "Yorumlar yalnızca ilk 15 dakika içinde düzenlenebilir veya silinebilir",
      ),
    ).toBeTruthy();
    expect((field as HTMLTextAreaElement).value).toBe("yeni");
    expect(screen.getByText("(düzenlendi)")).toBeTruthy();
  });
  it("sayfadan ayrılınca önizleme adresini serbest bırakır", async () => {
    const user = userEvent.setup();
    mock.attachments.mockResolvedValue([
      {
        id: 9,
        uploadedById: 1,
        originalName: "test.png",
        mimeType: "image/png",
        sizeBytes: 8,
        createdAt: new Date().toISOString(),
      },
    ]);
    const view = show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledOnce());
    expect(mock.download).toHaveBeenCalledWith(2, 9, expect.any(AbortSignal));
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });
  it("5 MB üstü yüklenmeden reddedilir", async () => {
    const user = userEvent.setup();
    const view = show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    const file = new File(["x"], "large.jpg", { type: "image/jpeg" });
    Object.defineProperty(file, "size", { value: 5242881 });
    await user.upload(
      view.container.querySelector("input[type=file]") as HTMLInputElement,
      file,
    );
    expect(
      await screen.findByText("Dosya en fazla 5 MB olabilir"),
    ).toBeTruthy();
    expect(mock.upload).not.toHaveBeenCalled();
  });
});
