import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider, message } from "antd";
import { AxiosError } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapAssignmentModal } from "./map-assignment-modal";
import { orderKey } from "../../work-orders/work-orders.api";
import type { WorkOrder } from "../../work-orders/work-orders";
const api = vi.hoisted(() => ({
  get: vi.fn(),
  teams: vi.fn(),
  change: vi.fn(),
}));
vi.mock("../../work-orders/work-orders.api", async (original) => ({
  ...(await original<typeof import("../../work-orders/work-orders.api")>()),
  getWorkOrder: api.get,
  getActiveOrderTeams: api.teams,
  changeWorkOrderStatus: api.change,
}));
const order: WorkOrder = {
  id: 18,
  code: "IE-18",
  title: "Konumlu bakım",
  description: null,
  priority: "HIGH",
  status: "OPEN",
  teamId: null,
  version: 7,
  dueAt: "2099-01-01T00:00:00Z",
};
const team = { id: 7, name: "Saha Ekibi", isActive: true };
let client: QueryClient;
const close = vi.fn();
function setup(cached?: WorkOrder) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  if (cached) client.setQueryData(orderKey(order.id), cached);
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <MapAssignmentModal orderId={18} onClose={close} />
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), invalidate };
}
const submit = () =>
  within(screen.getByRole("dialog")).getByRole("button", {
    name: /Ata$/,
  });
async function choose(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() =>
    expect(screen.getByRole("combobox")).not.toHaveProperty("disabled", true),
  );
  await user.click(screen.getByRole("combobox"));
  await user.click(
    await screen.findByText("Saha Ekibi", {
      selector: ".ant-select-item-option-content",
    }),
  );
}
function conflict(message: string, version = false) {
  return new AxiosError(message, "409", undefined, undefined, {
    status: 409,
    data: {
      message,
      ...(version ? { details: { code: "WORK_ORDER_VERSION_CONFLICT" } } : {}),
    },
  } as never);
}
beforeEach(() => {
  vi.resetAllMocks();
  api.get.mockResolvedValue(order);
  api.teams.mockResolvedValue([team]);
  vi.spyOn(message, "success").mockImplementation(() => undefined as never);
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.restoreAllMocks();
});
describe("Haritadan atama penceresi", () => {
  it("ekip seçmeden kaydetmez; sunucudaki sürümle mevcut atama endpointini çağırır", async () => {
    const updated = {
      ...order,
      status: "ASSIGNED" as const,
      teamId: 7,
      version: 8,
    };
    api.get.mockResolvedValueOnce(order).mockResolvedValue(updated);
    api.change.mockResolvedValue(updated);
    const { user, invalidate } = setup();
    await waitFor(() => expect(submit()).toHaveProperty("disabled", false));
    await user.click(submit());
    expect(await screen.findByText("Atanacak ekibi seçin.")).toBeTruthy();
    expect(api.change).not.toHaveBeenCalled();
    await choose(user);
    await user.click(submit());
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    expect(api.change).toHaveBeenCalledWith(18, 7, "ASSIGNED", { teamId: 7 });
    expect(client.getQueryData(orderKey(18))).toMatchObject({
      status: "ASSIGNED",
      teamId: 7,
      version: 8,
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["work-orders"] });
  });
  it("önbellekteki eski sürümle atamaz; güncel detay yüklenene kadar bekler", async () => {
    let resolve!: (value: WorkOrder) => void;
    api.get.mockReturnValue(
      new Promise<WorkOrder>((done) => {
        resolve = done;
      }),
    );
    setup({ ...order, version: 1 });
    expect(submit()).toHaveProperty("disabled", true);
    resolve(order);
    await waitFor(() => expect(submit()).toHaveProperty("disabled", false));
    expect(api.change).not.toHaveBeenCalled();
  });
  it("pasif ekipleri seçeneklere eklemez", async () => {
    api.teams.mockResolvedValue([
      team,
      { id: 9, name: "Pasif Ekip", isActive: false },
    ]);
    const { user } = setup();
    await waitFor(() => expect(submit()).toHaveProperty("disabled", false));
    await user.click(screen.getByRole("combobox"));
    expect(
      await screen.findByText("Saha Ekibi", {
        selector: ".ant-select-item-option-content",
      }),
    ).toBeTruthy();
    expect(screen.queryByText("Pasif Ekip")).toBeNull();
  });
  it.each(["ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const)(
    "güncel durum %s ise atamayı engeller",
    async (status) => {
      api.get.mockResolvedValue({ ...order, status });
      setup();
      expect(
        await screen.findByText("Bu iş emri artık atamaya uygun değil."),
      ).toBeTruthy();
      expect(submit()).toHaveProperty("disabled", true);
      expect(api.change).not.toHaveBeenCalled();
    },
  );
  it("uygun ekip yoksa kayıt yapılamaz", async () => {
    api.teams.mockResolvedValue([]);
    setup();
    expect(
      await screen.findByText("Atamaya uygun ekip bulunamadı"),
    ).toBeTruthy();
    expect(submit()).toHaveProperty("disabled", true);
  });
  it("ekip yükleme hatası yenilenebilir", async () => {
    api.teams
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue([team]);
    const { user } = setup();
    expect(await screen.findByText("Ekipler yüklenemedi")).toBeTruthy();
    expect(submit()).toHaveProperty("disabled", true);
    await user.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() => expect(submit()).toHaveProperty("disabled", false));
  });
  it("detay hatası atamayı engeller", async () => {
    api.get.mockRejectedValue(new Error("offline"));
    setup();
    expect(await screen.findByText("İş emri yüklenemedi")).toBeTruthy();
    expect(submit()).toHaveProperty("disabled", true);
  });
  it("sürüm çakışmasında otomatik tekrar atamaz; Yenile sonrası yeni sürümü kullanır", async () => {
    api.change
      .mockRejectedValueOnce(conflict("Kayıt değişti", true))
      .mockResolvedValue({
        ...order,
        status: "ASSIGNED",
        version: 9,
        teamId: 7,
      });
    const { user } = setup();
    await choose(user);
    await user.click(submit());
    expect(
      await screen.findByText(
        "Kayıt değişti. Güncel veriyi yüklemek için Yenile'ye bas.",
      ),
    ).toBeTruthy();
    expect(submit()).toHaveProperty("disabled", true);
    expect(api.change).toHaveBeenCalledTimes(1);
    api.get.mockResolvedValue({ ...order, version: 8 });
    await user.click(screen.getByRole("button", { name: "Yenile" }));
    await choose(user);
    await user.click(submit());
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
    expect(api.change).toHaveBeenLastCalledWith(18, 8, "ASSIGNED", {
      teamId: 7,
    });
  });
  it("aktif üye kalmaması hatasında ekipleri yeniler; bunu sürüm çakışması gibi göstermez", async () => {
    const { user } = setup();
    await choose(user);
    api.change.mockRejectedValue(conflict("Ekibin aktif üyesi bulunmuyor"));
    api.teams.mockResolvedValue([]);
    await user.click(submit());
    expect(
      await screen.findByText("Ekibin aktif üyesi bulunmuyor"),
    ).toBeTruthy();
    expect(
      await screen.findByText("Atamaya uygun ekip bulunamadı"),
    ).toBeTruthy();
    expect(
      screen.queryByText(
        "Kayıt değişti. Güncel veriyi yüklemek için Yenile'ye bas.",
      ),
    ).toBeNull();
    expect(close).not.toHaveBeenCalled();
    expect(api.change).toHaveBeenCalledTimes(1);
  });
  it("kayıt sürerken ikinci istek ve pencereyi kapatma engellenir", async () => {
    let resolve!: (value: WorkOrder) => void;
    api.change.mockReturnValue(
      new Promise<WorkOrder>((done) => {
        resolve = done;
      }),
    );
    const { user } = setup();
    await choose(user);
    await user.click(submit());
    expect(submit()).toHaveProperty("disabled", true);
    const cancel = screen.getByRole("button", { name: "Vazgeç" });
    expect(cancel).toHaveProperty("disabled", true);
    await user.click(cancel);
    expect(close).not.toHaveBeenCalled();
    expect(api.change).toHaveBeenCalledTimes(1);
    resolve({ ...order, status: "ASSIGNED", teamId: 7, version: 8 });
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  });
});
