import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NearbyStaffCard } from "./nearby-staff-card";
import { getNearbyStaff } from "../api/live-staff.api";
import type { WorkOrder } from "./work-orders";
vi.mock("../api/live-staff.api", async (original) => ({
  ...(await original<typeof import("../api/live-staff.api")>()),
  getNearbyStaff: vi.fn(),
}));
const api = vi.mocked(getNearbyStaff);
let client: QueryClient;
const order: WorkOrder = {
  id: 18,
  code: "IE-18",
  title: "Test",
  status: "OPEN",
  priority: "MEDIUM",
  teamId: null,
  version: 1,
  dueAt: "2099-01-01T00:00:00Z",
  description: null,
  location: { lat: 41, lng: 29 },
};
function setup(value = order) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NearbyStaffCard order={value} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  api.mockReset();
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  client?.clear();
});
it("konumsuz iş emri için istek yapmaz ve açıklama gösterir", () => {
  setup({ ...order, location: null });
  expect(
    screen.getByText(
      "Yakındaki personeli görmek için iş emrine konum ekleyin.",
    ),
  ).toBeTruthy();
  expect(api).not.toHaveBeenCalled();
});
it("ad, ekip ve tek ondalık km; güvenli metin ve mesafeye göre sıralama", async () => {
  const row = {
    id: 1,
    firstName: "Ayşe",
    lastName: "İnce",
    teamId: 7,
    teamName: "Batı",
    location: { lat: 41, lng: 29 },
    recordedAt: new Date().toISOString(),
    distanceM: 1200,
  };
  api.mockResolvedValue([
    { ...row, id: 2, firstName: "Mehmet", distanceM: 4900 },
    row,
    {
      ...row,
      id: 3,
      firstName: "Offline",
      recordedAt: new Date(Date.now() - 480000).toISOString(),
      distanceM: 100,
    },
  ]);
  setup();
  expect(await screen.findByText("Ayşe İnce")).toBeTruthy();
  expect(screen.getByText("1,2 km")).toBeTruthy();
  expect(screen.getByText("4,9 km")).toBeTruthy();
  expect(screen.queryByText("Offline İnce")).toBeNull();
  const names = screen.getAllByRole("listitem").map((node) => node.textContent);
  expect(names[0]).toContain("Ayşe");
  expect(api.mock.calls[0][0]).toBe(18);
});
it("boş ve hata durumları ayrıdır; Yenile ile toparlar", async () => {
  api.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
  setup();
  expect(
    await screen.findByText("Yakındaki personel yüklenemedi"),
  ).toBeTruthy();
  screen.getByRole("button", { name: "Yenile" }).click();
  await waitFor(() =>
    expect(
      screen.getByText("5 km içinde çevrimiçi personel bulunamadı."),
    ).toBeTruthy(),
  );
  expect(screen.queryByText("Yakındaki personel yüklenemedi")).toBeNull();
});
it("İngilizce mesafe biçimi", async () => {
  window.localStorage.setItem("mini-wfm-language", "en");
  api.mockResolvedValue([
    {
      id: 1,
      firstName: "Ayşe",
      lastName: "İnce",
      teamId: null,
      teamName: null,
      location: { lat: 41, lng: 29 },
      recordedAt: new Date().toISOString(),
      distanceM: 1250,
    },
  ]);
  setup();
  expect(await screen.findByText("1.3 km")).toBeTruthy();
  expect(screen.getByText(/No team/)).toBeTruthy();
});

it("detayda da 10 saniyede yeniler, arka planda durur ve görünür olunca devam eder", async () => {
  vi.useFakeTimers();
  const visible = (value: string) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  };
  try {
    visible("visible");
    api.mockResolvedValue([]);
    const view = setup();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(api).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(api).toHaveBeenCalledTimes(2);
    act(() => visible("hidden"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(api).toHaveBeenCalledTimes(2);
    act(() => visible("visible"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(api).toHaveBeenCalledTimes(3);
    view.unmount();
  } finally {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  }
});
