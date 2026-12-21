import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  render,
  screen,
  waitFor,
  within,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { ConfigProvider } from "antd";
import { AxiosError } from "axios";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { OrderSections } from "./order-collaboration";
const mock = vi.hoisted(() => ({
  role: "PLANNER",
  comments: vi.fn(),
  attachments: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
  upload: vi.fn(),
  removeAttachment: vi.fn(),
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
  deleteAttachment: mock.removeAttachment,
}));
function CollaborationTabs() {
  const [active, selectTab] = useState("comments");
  return (
    <OrderSections
      id={2}
      active={active}
      selectTab={selectTab}
      overview={null}
      location={null}
      materials={null}
      history={null}
    />
  );
}
function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <CollaborationTabs />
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
  mock.removeAttachment.mockResolvedValue(undefined);
  mock.remove.mockResolvedValue(undefined);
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
    await screen.findByRole("tab", { name: /Yorumlar\s*\(0\)/ });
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
    await screen.findByRole("tab", { name: /Yorumlar\s*\(0\)/ });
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
  it("yatay kart dosya adı, tür, thumbnail ve bağımsız aksiyonları korur", async () => {
    mock.attachments.mockResolvedValue([
      {
        id: 9,
        uploadedById: 1,
        originalName: "Ekran görüntüsü.png",
        mimeType: "image/png",
        sizeBytes: 53965,
        createdAt: new Date().toISOString(),
      },
      {
        id: 10,
        uploadedById: 1,
        originalName: "uzun-belge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 896000,
        createdAt: new Date().toISOString(),
      },
    ]);
    const user = userEvent.setup(),
      view = show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    const name = await screen.findByText("Ekran görüntüsü.png");
    expect(name.getAttribute("title")).toBe("Ekran görüntüsü.png");
    const cards = view.container.querySelectorAll(".attachment-card");
    expect(cards).toHaveLength(2);
    expect(within(cards[0] as HTMLElement).getByText("PNG")).toBeTruthy();
    expect(within(cards[1] as HTMLElement).getByText("PDF")).toBeTruthy();
    await waitFor(() =>
      expect(
        (
          within(cards[0] as HTMLElement).getByRole("button", {
            name: "Önizle",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    expect(
      within(cards[1] as HTMLElement).queryByRole("button", { name: "Önizle" }),
    ).toBeNull();
    await user.click(
      within(cards[0] as HTMLElement).getByRole("button", { name: "Önizle" }),
    );
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });
  it("ek silme onayı mevcut endpoint'e gider", async () => {
    mock.attachments.mockResolvedValue([
      {
        id: 10,
        uploadedById: 1,
        originalName: "belge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        createdAt: new Date().toISOString(),
      },
    ]);
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    await user.click(await screen.findByRole("button", { name: "Sil" }));
    const confirmation = await screen.findByRole("tooltip");
    await user.click(within(confirmation).getByRole("button", { name: "Sil" }));
    await waitFor(() =>
      expect(mock.removeAttachment).toHaveBeenCalledWith(2, 10),
    );
  });
  it("viewer ekleri görüntüler; silme ve yükleme aksiyonu görmez", async () => {
    mock.role = "VIEWER";
    mock.attachments.mockResolvedValue([
      {
        id: 10,
        uploadedById: 1,
        originalName: "belge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        createdAt: new Date().toISOString(),
      },
    ]);
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    expect(await screen.findByRole("button", { name: "İndir" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sil" })).toBeNull();
    expect(
      screen.queryByText("Dosyaları buraya sürükleyin veya seçin"),
    ).toBeNull();
  });
  it.each([
    ["bad.xls", "application/vnd.ms-excel"],
    ["bad.txt", "text/plain"],
    ["bad.zip", "application/zip"],
    ["bad.svg", "image/svg+xml"],
    ["bad.exe", "image/png"],
    ["no-extension", ""],
  ])(
    "drag/drop never silently discards unsupported files: %s",
    async (name, type) => {
      const user = userEvent.setup(),
        view = show();
      await user.click(screen.getByRole("tab", { name: /Ekler/ }));
      fireEvent.drop(
        view.container.querySelector(".ant-upload-drag .ant-upload-btn")!,
        {
          dataTransfer: { files: [new File(["x"], name, { type })], items: [] },
        },
      );
      expect(
        (await screen.findAllByText(`${name}: Desteklenmeyen dosya türü`))
          .length,
      ).toBeGreaterThan(0);
      expect(mock.upload).not.toHaveBeenCalled();
    },
  );
  it("file chooser override reports unsupported selection too", async () => {
    const user = userEvent.setup({ applyAccept: false }),
      view = show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    await user.upload(
      view.container.querySelector("input[type=file]") as HTMLInputElement,
      new File(["text"], "notes.txt", { type: "text/plain" }),
    );
    expect(
      (await screen.findAllByText("notes.txt: Desteklenmeyen dosya türü"))
        .length,
    ).toBeGreaterThan(0);
    expect(mock.upload).not.toHaveBeenCalled();
  });
  it("a mixed drop shows rejected files and still uploads its valid PNG", async () => {
    mock.upload.mockResolvedValue({ id: 42 });
    const user = userEvent.setup(),
      view = show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    const good = new File(["png"], "good.png", { type: "image/png" });
    fireEvent.drop(
      view.container.querySelector(".ant-upload-drag .ant-upload-btn")!,
      {
        dataTransfer: {
          files: [
            new File(["txt"], "bad.txt", { type: "text/plain" }),
            good,
            new File(["zip"], "bad.zip", { type: "application/zip" }),
          ],
          items: [],
        },
      },
    );
    await waitFor(() => expect(mock.upload).toHaveBeenCalledTimes(1));
    expect(mock.upload).toHaveBeenCalledWith(
      2,
      good,
      expect.any(AbortSignal),
      expect.any(Function),
    );
    expect(
      (await screen.findAllByText("bad.txt: Desteklenmeyen dosya türü")).length,
    ).toBeGreaterThan(0);
    expect(
      await screen.findByText("bad.zip: Desteklenmeyen dosya türü"),
    ).toBeTruthy();
  });
  it("a batch cannot queue more files than the remaining attachment slots", async () => {
    mock.attachments.mockResolvedValue(
      Array.from({ length: 9 }, (_, i) => ({
        id: i + 1,
        uploadedById: 1,
        originalName: `old${i}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: 100,
        createdAt: new Date().toISOString(),
      })),
    );
    mock.upload.mockResolvedValue({ id: 42 });
    const user = userEvent.setup(),
      view = show();
    await user.click(screen.getByRole("tab", { name: /Ekler/ }));
    await screen.findByText("old0.pdf");
    fireEvent.drop(
      view.container.querySelector(".ant-upload-drag .ant-upload-btn")!,
      {
        dataTransfer: {
          files: [
            new File(["pdf"], "one.pdf", { type: "application/pdf" }),
            new File(["pdf"], "two.pdf", { type: "application/pdf" }),
          ],
          items: [],
        },
      },
    );
    await waitFor(() => expect(mock.upload).toHaveBeenCalledTimes(1));
    expect(
      (
        await screen.findAllByText(
          "two.pdf: Bir iş emrine en fazla 10 dosya eklenebilir",
        )
      ).length,
    ).toBeGreaterThan(0);
  });
  it("admin deletes another authors old comment while edit stays hidden", async () => {
    mock.role = "ADMIN";
    mock.comments.mockResolvedValue({
      data: [
        {
          id: 77,
          authorId: 9,
          authorName: "other",
          body: "eski kayıt",
          createdAt: "2020-01-01T00:00:00Z",
          updatedAt: "2020-01-01T00:00:00Z",
          edited: false,
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
    });
    const user = userEvent.setup();
    show();
    await screen.findByText("eski kayıt");
    expect(screen.queryByRole("button", { name: "Düzenle" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Sil" }));
    const confirm = await screen.findByRole("tooltip");
    await user.click(within(confirm).getByRole("button", { name: "Sil" }));
    await waitFor(() => expect(mock.remove).toHaveBeenCalledWith(2, 77));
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
      (await screen.findAllByText("large.jpg: Dosya en fazla 5 MB olabilir"))
        .length > 0,
    ).toBeTruthy();
    expect(mock.upload).not.toHaveBeenCalled();
  });
});
