import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AccountNotificationsPage } from "./account-notifications-page";
import {
  myNotifications,
  unreadNotificationCount,
  readAllNotifications,
  readNotification,
} from "../api/account-notifications";
import { getNotifications } from "../api/operations";
import { listWorkOrders } from "../work-orders/work-orders.api";
const navigate = vi.hoisted(() => vi.fn());
vi.mock("../navigation/use-smart-navigation", () => ({
  useReturnNavigate: () => navigate,
}));
vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { id: 2 } } }),
}));
vi.mock("../api/account-notifications", () => ({
  myNotifications: vi.fn(),
  unreadNotificationCount: vi.fn(),
  readAllNotifications: vi.fn(),
  readNotification: vi.fn(),
}));
vi.mock("../api/operations", () => ({ getNotifications: vi.fn() }));
vi.mock("../work-orders/work-orders.api", () => ({ listWorkOrders: vi.fn() }));
vi.mock("../hooks/use-workspace-records", () => ({
  useWorkspacePeople: () => ({
    data: [
      {
        id: 3,
        firstName: "Ali",
        lastName: "Yılmaz",
        registrationNumber: "P-001",
      },
    ],
    isPending: false,
    isError: false,
  }),
}));
const row = {
  id: 8,
  type: "workOrderOverdue",
  title: "İş emri gecikti",
  body: "IE-2026-00018 gecikti",
  createdAt: "2026-12-10T10:00:00.000Z",
  readAt: null,
  entityType: "WORK_ORDER",
  entityId: 18,
};
let client: QueryClient;
function setup() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/notifications"]}>
        <AccountNotificationsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(unreadNotificationCount).mockResolvedValue({ count: 1 });
  vi.mocked(myNotifications).mockImplementation(
    async (page = 1, unread = false) => ({
      data: unread ? [] : [row],
      total: unread ? 0 : 25,
      page,
      limit: 10,
    }),
  );
  vi.mocked(readAllNotifications).mockResolvedValue({ updated: 1 });
  vi.mocked(readNotification).mockResolvedValue({
    ...row,
    readAt: row.createdAt,
  });
  vi.mocked(getNotifications).mockResolvedValue({
    data: [
      {
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        createdAt: row.createdAt,
        workforceUserId: 3,
      },
    ],
    total: 1,
    page: 1,
    limit: 10,
  });
  vi.mocked(listWorkOrders).mockResolvedValue({
    data: [{ id: 18, code: "IE-2026-00018" }],
    total: 1,
  } as Awaited<ReturnType<typeof listWorkOrders>>);
});
afterEach(() => client?.clear());
it("hesap sayfalaması ve okunmamış filtresi aynı parametreleri taşır, filtre sayfayı bire döndürür", async () => {
  setup();
  await screen.findByText("İş emri gecikti");
  fireEvent.click(screen.getByTitle("2"));
  await waitFor(() =>
    expect(myNotifications).toHaveBeenCalledWith(
      2,
      false,
      expect.any(AbortSignal),
    ),
  );
  fireEvent.click(screen.getByRole("switch", { name: "Yalnız okunmamışlar" }));
  await waitFor(() =>
    expect(myNotifications).toHaveBeenCalledWith(
      1,
      true,
      expect.any(AbortSignal),
    ),
  );
  expect(
    await screen.findByText("Okunmamış bildiriminiz bulunmuyor."),
  ).toBeTruthy();
  expect(
    screen.getByText(
      "Diğer bildirimlerinizi görmek için okunmamış filtresini kapatabilirsiniz.",
    ),
  ).toBeTruthy();
});
it("hesapta toplu okuma ve tek bildirimden detaya gitme korunur", async () => {
  setup();
  await screen.findByText("İş emri gecikti");
  fireEvent.click(
    screen.getByRole("button", { name: "Tümünü okundu işaretle" }),
  );
  await waitFor(() => expect(readAllNotifications).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: /İş emri gecikti/ }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("/work-orders/18"));
});
it("personel bilgi kartı, filtreleri ve boş durumu korunur; aynı satır tasarımı detay aksiyonunu çalıştırır", async () => {
  const view = setup();
  fireEvent.click(screen.getByRole("tab", { name: "Personel bildirimleri" }));
  expect(await screen.findByText("Operasyon bildirim merkezi")).toBeTruthy();
  expect(screen.getByLabelText("Bildirim türü")).toBeTruthy();
  expect(screen.getByLabelText("Tarih aralığı")).toBeTruthy();
  expect(
    screen.getByText("Bildirimlerini görmek istediğiniz personeli seçin."),
  ).toBeTruthy();
  expect(getNotifications).not.toHaveBeenCalled();
  fireEvent.mouseDown(screen.getByLabelText("Personel"));
  fireEvent.click(await screen.findByText("Ali Yılmaz · P-001"));
  await screen.findByText("İş emri gecikti");
  expect(getNotifications).toHaveBeenCalledWith(
    {
      workforceUserId: 3,
      type: undefined,
      from: undefined,
      to: undefined,
      page: 1,
      limit: 10,
    },
    expect.any(AbortSignal),
  );
  expect(
    view.container.querySelector(".personnel-notification-list .notice-item"),
  ).toBeTruthy();
  expect(screen.queryByText("Okunmadı")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "İş emrini aç" }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("/work-orders/18"));
  fireEvent.click(screen.getByRole("button", { name: "Filtreleri temizle" }));
  expect(
    await screen.findByText(
      "Bildirimlerini görmek istediğiniz personeli seçin.",
    ),
  ).toBeTruthy();
});
it("okuma hatasında yönlendirme yapılmaz ve kullanıcı tekrar deneyebilir", async () => {
  vi.mocked(readNotification).mockRejectedValue(new Error("offline"));
  setup();
  await screen.findByText("İş emri gecikti");
  fireEvent.click(screen.getByRole("button", { name: /İş emri gecikti/ }));
  expect(await screen.findByText("Bildirim güncellenemedi")).toBeTruthy();
  expect(navigate).not.toHaveBeenCalled();
});
