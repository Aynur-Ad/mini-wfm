import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NotificationBell } from "./notification-bell";
import {
  myNotifications,
  unreadNotificationCount,
  readNotification,
  readAllNotifications,
} from "../api/account-notifications";
vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { id: 2 } } }),
}));
vi.mock("../navigation/use-smart-navigation", () => ({
  useReturnNavigate: () => vi.fn(),
}));
vi.mock("../api/account-notifications", () => ({
  myNotifications: vi.fn(),
  unreadNotificationCount: vi.fn(),
  readNotification: vi.fn(),
  readAllNotifications: vi.fn(),
}));
let client: QueryClient;
function setup() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route path="*" element={<NotificationBell />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(myNotifications).mockResolvedValue({
    data: [],
    total: 0,
    page: 1,
    limit: 10,
  });
  vi.mocked(unreadNotificationCount).mockResolvedValue({ count: 0 });
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.useRealTimers();
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  });
});
it.each([
  [0, null],
  [5, "5"],
  [120, "99+"],
])("rozet %i", async (count, label) => {
  vi.mocked(unreadNotificationCount).mockResolvedValue({ count });
  const view = setup();
  await waitFor(() => expect(unreadNotificationCount).toHaveBeenCalled());
  if (label) expect(await screen.findByText(label)).toBeTruthy();
  else expect(view.container.querySelector(".ant-badge-count")).toBeNull();
  expect(myNotifications).not.toHaveBeenCalled();
});
it("zil son on bildirimi açar; okuma ve tümünü okuma rozet sorgusunu yeniler", async () => {
  const row = {
    id: 8,
    type: "workOrderOverdue",
    title: "İş emri gecikti",
    body: "IE-2026-00018 gecikti",
    entityType: "WORK_ORDER",
    entityId: 18,
    createdAt: new Date().toISOString(),
    readAt: null,
  };
  vi.mocked(unreadNotificationCount).mockResolvedValue({ count: 1 });
  vi.mocked(myNotifications).mockResolvedValue({
    data: [row],
    total: 1,
    page: 1,
    limit: 10,
  });
  vi.mocked(readAllNotifications).mockResolvedValue({ updated: 1 });
  vi.mocked(readNotification).mockResolvedValue({
    ...row,
    readAt: new Date().toISOString(),
  });
  const view = setup();
  fireEvent.click(screen.getByRole("button", { name: "Bildirimler" }));
  expect(await screen.findByText("İş emri gecikti")).toBeTruthy();
  expect(
    document.querySelector(".account-notification-feed .is-unread"),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Tümünü okundu/ }));
  await waitFor(() => expect(readAllNotifications).toHaveBeenCalledTimes(1));
  await waitFor(() =>
    expect(
      vi.mocked(unreadNotificationCount).mock.calls.length,
    ).toBeGreaterThan(1),
  );
  fireEvent.click(screen.getByRole("button", { name: /İş emri gecikti/ }));
  await waitFor(() =>
    expect(readNotification).toHaveBeenCalledWith(8, expect.anything()),
  );
  expect(view.container).toBeTruthy();
});
it("30 saniyede yeniler ve arka planda durur", async () => {
  vi.useFakeTimers();
  const visible = (value: string) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  visible("visible");
  setup();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(unreadNotificationCount).toHaveBeenCalledTimes(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30000);
  });
  expect(unreadNotificationCount).toHaveBeenCalledTimes(2);
  act(() => visible("hidden"));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60000);
  });
  expect(unreadNotificationCount).toHaveBeenCalledTimes(2);
});

it("pop-up alt bağlantıyı korur; Escape kapatır ve odağı zile geri verir", async () => {
  setup();
  const trigger = screen.getByRole("button", { name: "Bildirimler" });
  fireEvent.click(trigger);
  const link = await screen.findByRole("link", {
    name: "Tüm bildirimleri gör",
  });
  expect(link.getAttribute("href")).toBe("/notifications");
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  const scroll = screen.getByLabelText("Son bildirimler");
  scroll.focus();
  fireEvent.keyDown(scroll, { key: "Escape" });
  await waitFor(() =>
    expect(trigger.getAttribute("aria-expanded")).toBe("false"),
  );
  expect(document.activeElement).toBe(trigger);
});
