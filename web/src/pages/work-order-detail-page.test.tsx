import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import { ConfigProvider } from "antd";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkOrderDetailPage } from "./work-order-detail-page";
import type { WorkOrder } from "../work-orders/work-orders";

const mock = vi.hoisted(() => ({
  role: "ADMIN",
  get: vi.fn(),
  history: vi.fn(),
  teams: vi.fn(),
  activeTeams: vi.fn(),
  update: vi.fn(),
  change: vi.fn(),
}));

vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { role: mock.role } } }),
}));

vi.mock("../work-orders/work-orders.api", async (original) => ({
  ...(await original<typeof import("../work-orders/work-orders.api")>()),
  getWorkOrder: mock.get,
  getWorkOrderHistory: mock.history,
  getOrderTeams: mock.teams,
  getActiveOrderTeams: mock.activeTeams,
  updateWorkOrder: mock.update,
  changeWorkOrderStatus: mock.change,
}));

vi.mock("../work-orders/order-collaboration.api", async (original) => ({
  ...(await original<
    typeof import("../work-orders/order-collaboration.api")
  >()),
  getComments: async () => ({ data: [], total: 0, page: 1, limit: 20 }),
  getAttachments: async () => [],
}));
const order: WorkOrder = {
  id: 1,
  code: "IE-2026-00001",
  title: "Pompa bakımı",
  description: "Motor kontrolü",
  dueAt: "2020-01-01T10:00:00Z",
  priority: "HIGH",
  status: "OPEN",
  teamId: null,
  version: 1,
};

function renderOrder(search = "") {
  const user = userEvent.setup();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <MemoryRouter initialEntries={["/work-orders/1" + search]}>
          <Routes>
            <Route path="/work-orders/:id" element={<WorkOrderDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return user;
}

beforeEach(() => {
  vi.resetAllMocks();
  mock.role = "ADMIN";
  mock.get.mockResolvedValue(order);
  mock.teams.mockResolvedValue([{ id: 7, name: "Saha", isActive: true }]);
  mock.activeTeams.mockResolvedValue([{ id: 7, name: "Saha", isActive: true }]);
  mock.history.mockResolvedValue([
    {
      id: 1,
      fromStatus: null,
      toStatus: "OPEN",
      teamId: null,
      reason: null,
      changedAt: order.dueAt,
      changedBy: { id: 1, username: "admin" },
    },
  ]);
});

describe("İş emri detayı", () => {
  it("ekip uygunluğu hatasında modalı açık tutar ve başka ekiple yeniden atamaya izin verir", async () => {
    mock.activeTeams.mockResolvedValue([
      { id: 7, name: "Saha", isActive: true },
      { id: 9, name: "Yedek saha", isActive: true },
    ]);
    mock.change
      .mockRejectedValueOnce(
        Object.assign(new AxiosError("409"), {
          response: {
            status: 409,
            data: { message: "Ekibin aktif üyesi bulunmuyor" },
          },
        }),
      )
      .mockResolvedValueOnce({
        ...order,
        status: "ASSIGNED",
        teamId: 9,
        version: 2,
      });
    const user = renderOrder();
    await user.click(await screen.findByRole("button", { name: "Ata" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(await screen.findByText("Saha"));
    await user.click(within(dialog).getByRole("button", { name: "Ata" }));
    expect(
      await within(dialog).findByText("Ekibin aktif üyesi bulunmuyor"),
    ).toBeTruthy();
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(
      (screen.getByRole("button", { name: "Düzenle" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(await screen.findByText("Yedek saha"));
    await user.click(within(dialog).getByRole("button", { name: "Ata" }));
    expect(mock.change).toHaveBeenLastCalledWith(1, 1, "ASSIGNED", {
      teamId: 9,
    });
  });

  it("sürüm çakışmasını hata kodundan tanır ve yenilemeye kadar işlemleri kilitler", async () => {
    mock.change.mockRejectedValue(
      Object.assign(new AxiosError("409"), {
        response: {
          status: 409,
          data: {
            message: "Güncel kayıtla tekrar deneyin",
            details: { code: "WORK_ORDER_VERSION_CONFLICT" },
          },
        },
      }),
    );
    const user = renderOrder();
    await user.click(await screen.findByRole("button", { name: "Ata" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(await screen.findByText("Saha"));
    await user.click(within(dialog).getByRole("button", { name: "Ata" }));
    expect(
      await screen.findByText("Güncel kayıtla tekrar deneyin"),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Ata" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("atama listesini modal açılınca yükler, pasif ekipleri göstermez ve aktif ekibe atar", async () => {
    mock.activeTeams.mockResolvedValue([
      { id: 7, name: "Aktif saha", isActive: true },
      { id: 8, name: "Pasif saha", isActive: false },
    ]);
    mock.change.mockResolvedValue({
      ...order,
      status: "ASSIGNED",
      teamId: 7,
      version: 2,
    });
    const user = renderOrder();
    await screen.findByText(order.title);
    expect(mock.activeTeams).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Ata" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(await screen.findByText("Aktif saha"));
    expect(screen.queryByText("Pasif saha")).toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "Ata" }));
    expect(mock.change).toHaveBeenCalledWith(1, 1, "ASSIGNED", { teamId: 7 });
  });

  it("aktif ekip yoksa atama isteği gönderilmesini engeller", async () => {
    mock.activeTeams.mockResolvedValue([]);
    const user = renderOrder();
    await user.click(await screen.findByRole("button", { name: "Ata" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox"));
    expect(
      await screen.findByText("Atamaya uygun ekip bulunamadı"),
    ).toBeTruthy();
    expect(
      (within(dialog).getByRole("button", { name: "Ata" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(mock.change).not.toHaveBeenCalled();
  });

  it("pasif ekibin adını detayda ve geçmişte korur", async () => {
    mock.get.mockResolvedValue({ ...order, status: "ASSIGNED", teamId: 8 });
    mock.teams.mockResolvedValue([
      { id: 8, name: "Eski saha", isActive: false },
    ]);
    mock.history.mockResolvedValue([
      {
        id: 1,
        fromStatus: "OPEN",
        toStatus: "ASSIGNED",
        teamId: 8,
        reason: null,
        changedAt: order.dueAt,
        changedBy: { id: 1, username: "admin" },
      },
    ]);
    renderOrder();
    expect(await screen.findByText("Eski saha")).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: "Durum geçmişi" }));
    expect(await screen.findByText(/admin · Eski saha/)).toBeTruthy();
    expect(mock.activeTeams).not.toHaveBeenCalled();
  });

  it("düzenleme sürümünü gönderir ve 409 sonrasında güncel emri yükler", async () => {
    const message = "Kayıt siz düzenlerken değişti, sayfayı yenileyin";
    const error = Object.assign(new AxiosError("409"), {
      response: { status: 409, data: { message } },
    });
    mock.update.mockRejectedValueOnce(error);
    const user = renderOrder();
    expect(await screen.findByText(order.title)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Düzenle/ }));
    const dialog = screen.getByRole("dialog");
    const title = within(dialog).getByLabelText("Başlık");
    await user.clear(title);
    await user.type(title, "Düzenlenen başlık");
    await user.click(within(dialog).getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(mock.update).toHaveBeenCalledWith(1, 1, {
      faultCodeVersion: "edas-v2",
      title: "Düzenlenen başlık",
      location: null,
      address: null,
      description: order.description,
      priority: "HIGH",
      reasonCode: null,
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
    });
    expect(
      (screen.getByRole("button", { name: "Ata" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    mock.get.mockResolvedValue({
      ...order,
      title: "Güncel başlık",
      version: 2,
    });
    await user.click(screen.getByRole("button", { name: /Yenile/ }));
    expect(
      await screen.findByRole("heading", { name: "Güncel başlık" }),
    ).toBeTruthy();
    expect(screen.queryByText(message)).toBeNull();
  });

  it("izleyicide geçmiş görünür ve değişiklik düğmeleri gizlenir", async () => {
    mock.role = "VIEWER";
    renderOrder("?tab=history");
    expect(await screen.findByText("İş emri oluşturuldu")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Düzenle|Ata|İptal Et/ }),
    ).toBeNull();
  });
  it("eski kodsuz kayıtlarda dört Belirtilmedi alanı gösterir", async () => {
    renderOrder();
    expect(await screen.findAllByText("Belirtilmedi")).toHaveLength(4);
  });
  it("eksik kapanış kodları için uyarır, durum isteği göndermez ve düzenlemeyi açar", async () => {
    mock.get.mockResolvedValue({ ...order, status: "IN_PROGRESS" });
    const user = renderOrder();
    await user.click(await screen.findByRole("button", { name: "Tamamla" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Kök Neden Kodu ve Çözüm Kodu seçilmelidir"),
    ).toBeTruthy();
    expect(
      (
        within(dialog).getByRole("button", {
          name: "Tamamla",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(mock.change).not.toHaveBeenCalled();
    await user.click(
      within(dialog).getByRole("button", { name: "Kodları düzenle" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "İş emrini düzenle" }),
    ).toBeTruthy();
  });
  it("kapanış kodları doluysa sürümüyle tamamlar ve kodları detayda korur", async () => {
    const coded = {
      ...order,
      status: "IN_PROGRESS",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-05",
    };
    mock.get.mockResolvedValue(coded);
    mock.change.mockImplementation(async () => {
      const completed = { ...coded, status: "COMPLETED", version: 2 };
      mock.get.mockResolvedValue(completed);
      return completed;
    });
    const user = renderOrder();
    await user.click(await screen.findByRole("button", { name: "Tamamla" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Tamamla",
      }),
    );
    expect(await screen.findByText("Tamamlandı")).toBeTruthy();
    expect(mock.change).toHaveBeenCalledWith(1, 1, "COMPLETED", {});
    expect(screen.getByText("KNK-02")).toBeTruthy();
    expect(screen.getByText("CZM-05")).toBeTruthy();
  });
  it("shows a small map only for an order with a location, preserving the detail and history", async () => {
    mock.get.mockResolvedValue({
      ...order,
      location: { lat: 41.037, lng: 28.9857 },
      address: "Taksim, İstanbul",
    });
    const user = renderOrder("?tab=location");
    const region = await screen.findByRole("region", { name: "Konum" });
    expect(within(region).getByText("Taksim, İstanbul")).toBeTruthy();
    expect(within(region).getByText(/41.037000/)).toBeTruthy();
    expect(
      await within(region).findByRole("button", { name: order.code }),
    ).toBeTruthy();
    expect(
      within(region).getByRole("link", { name: "OpenStreetMap" }),
    ).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Durum geçmişi" }));
    expect(await screen.findByText("İş emri oluşturuldu")).toBeTruthy();
    expect(mock.update).not.toHaveBeenCalled();
    expect(mock.change).not.toHaveBeenCalled();
  });
  it("does not add a map section to an order without a location", async () => {
    renderOrder("?tab=location");
    await screen.findByText(
      "Yakındaki personeli görmek için iş emrine konum ekleyin.",
    );
    expect(screen.queryByRole("region", { name: "Konum" })).toBeNull();
  });

  it("bilinmeyen sekmede genel bakışı açar ve geçmişi ancak istendiğinde yükler", async () => {
    const user = renderOrder("?tab=unknown");
    expect(
      await screen.findByRole("tab", { name: "Genel bakış", selected: true }),
    ).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    expect(screen.getByText(order.description!)).toBeTruthy();
    expect(mock.history).not.toHaveBeenCalled();
    await user.click(screen.getByRole("tab", { name: "Durum geçmişi" }));
    expect(await screen.findByText("İş emri oluşturuldu")).toBeTruthy();
    expect(mock.history).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Ata" })).toBeTruthy();
  });
  it("yorum taslağı sekmeler arasında korunur ve sayaçlar görünür", async () => {
    const user = renderOrder("?tab=comments");
    const input = await screen.findByRole("textbox", { name: "Yeni yorum" });
    await user.type(input, "Taslak");
    await user.click(await screen.findByRole("tab", { name: /Ekler.*0/ }));
    expect(await screen.findByText("Henüz ek bulunmuyor")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /Yorumlar.*0/ }));
    expect(
      (
        screen.getByRole("textbox", {
          name: "Yeni yorum",
        }) as HTMLTextAreaElement
      ).value,
    ).toBe("Taslak");
  });
});
