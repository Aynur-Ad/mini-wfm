import userEvent from "@testing-library/user-event";
import { message } from "antd";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapPage } from "./map-page";
import { getWorkOrderMap } from "../../api/work-order-map";

const assignment = vi.hoisted(() => ({
  role: "VIEWER",
  get: vi.fn(),
  teams: vi.fn(),
  change: vi.fn(),
}));
vi.mock("../../auth/use-session", () => ({
  useSession: () => ({ account: { data: { role: assignment.role } } }),
}));
vi.mock("../../work-orders/work-orders.api", async (original) => ({
  ...(await original<typeof import("../../work-orders/work-orders.api")>()),
  getWorkOrder: assignment.get,
  getActiveOrderTeams: assignment.teams,
  changeWorkOrderStatus: assignment.change,
}));

vi.mock("../../api/zones.api", async (original) => ({
  ...(await original<typeof import("../../api/zones.api")>()),
  getZones: vi.fn(async () => []),
}));

vi.mock("../../hooks/use-workspace-records", () => ({
  useWorkspaceTeams: () => ({ data: [], isPending: false, isError: false }),
}));

vi.mock("../../api/work-order-map", () => ({ getWorkOrderMap: vi.fn() }));
const getMap = vi.mocked(getWorkOrderMap);
let client: QueryClient;

function setup(entry = "/map") {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <MapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  assignment.role = "VIEWER";
  assignment.get.mockReset();
  assignment.teams.mockReset();
  assignment.change.mockReset();
  vi.spyOn(message, "success").mockImplementation(() => undefined as never);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(768);
});
afterEach(() => {
  client?.clear();
  vi.restoreAllMocks();
});

describe("map page with Leaflet", () => {
  it.each(["ADMIN", "PLANNER"])(
    "%s haritadan atar; harita alanı ve filtreler korunarak pinler yenilenir",
    async (role) => {
      assignment.role = role;
      const row = {
        id: 18,
        code: "IE-18",
        title: "Haritadan atama",
        priority: "HIGH" as const,
        status: "OPEN" as const,
        teamId: null,
        dueAt: "2099-01-01T00:00:00Z",
        isOverdue: false,
        address: null,
        location: { lat: 41.0082, lng: 28.9784 },
      };
      let current = {
        ...row,
        description: null,
        status: "OPEN" as "OPEN" | "ASSIGNED",
        teamId: null as number | null,
        version: 7,
      };
      assignment.get.mockImplementation(async () => current);
      assignment.teams.mockResolvedValue([
        { id: 7, name: "Saha Ekibi", isActive: true },
      ]);
      assignment.change.mockImplementation(async () => {
        current = { ...current, status: "ASSIGNED", teamId: 7, version: 8 };
        return current;
      });
      getMap.mockImplementation(async () => ({
        items: current.status === "OPEN" ? [row] : [],
        truncated: false,
      }));
      const view = setup("/map?status=OPEN&priority=HIGH");
      const canvas = view.container.querySelector(".leaflet-container"),
        user = userEvent.setup();
      fireEvent.click(
        await screen.findByRole("button", { name: "IE-18 · Yüksek" }),
      );
      const bbox = getMap.mock.calls[0][0];
      await user.click(screen.getByRole("button", { name: "Ata" }));
      const dialog = await screen.findByRole("dialog");
      await waitFor(() =>
        expect(within(dialog).getByRole("combobox")).not.toHaveProperty(
          "disabled",
          true,
        ),
      );
      await user.click(within(dialog).getByRole("combobox"));
      await user.click(
        await screen.findByText("Saha Ekibi", {
          selector: ".ant-select-item-option-content",
        }),
      );
      await user.click(within(dialog).getByRole("button", { name: /Ata$/ }));
      await screen.findByText("Bu alanda konumlu iş emri bulunamadı.");
      expect(assignment.change).toHaveBeenCalledWith(18, 7, "ASSIGNED", {
        teamId: 7,
      });
      expect(getMap).toHaveBeenCalledTimes(2);
      expect(getMap.mock.calls[1][0]).toBe(bbox);
      expect(getMap.mock.calls[1][2]).toEqual({
        status: ["OPEN"],
        priority: "HIGH",
      });
      expect(view.container.querySelector(".leaflet-container")).toBe(canvas);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      view.unmount();
    },
  );
  it("viewer harita popup'ında atama yapamaz", async () => {
    getMap.mockResolvedValue({
      items: [
        {
          id: 18,
          code: "IE-18",
          title: "İş emri",
          priority: "HIGH",
          status: "OPEN",
          teamId: null,
          dueAt: "2099-01-01T00:00:00Z",
          isOverdue: false,
          address: null,
          location: { lat: 41.0082, lng: 28.9784 },
        },
      ],
      truncated: false,
    });
    const view = setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "IE-18 · Yüksek" }),
    );
    await screen.findByRole("link", { name: "Detaya git" });
    expect(screen.queryByRole("button", { name: "Ata" })).toBeNull();
    expect(assignment.get).not.toHaveBeenCalled();
    view.unmount();
  });
  it("haritaya doğrudan girildiğinde ve filtreler daraltıldığında ana sayfaya döner", async () => {
    getMap.mockResolvedValue({ items: [], truncated: false });
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/map"]}>
          <Routes>
            <Route path="/map" element={<MapPage />} />
            <Route path="/dashboard" element={<p>Ana sayfa açıldı</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("link", { name: "Ana sayfaya dön" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Harita filtrelerini daralt" }),
    );
    fireEvent.click(screen.getByRole("link", { name: "Ana sayfaya dön" }));
    expect(await screen.findByText("Ana sayfa açıldı")).toBeTruthy();
    expect(view.container.querySelector(".leaflet-container")).toBeNull();
    view.unmount();
  });

  it("focuses the coordinates supplied by a work order detail link", async () => {
    getMap.mockResolvedValue({ items: [], truncated: false });
    const view = setup("/map?focusLat=39.93&focusLng=32.85");
    expect(view.container.querySelectorAll(".map-focus-frame")).toHaveLength(1);
    expect(view.container.querySelector(".map-focus-point")).toBeTruthy();
    expect(screen.getByText("Seçilen konum")).toBeTruthy();
    expect(screen.getByText("39.930000, 32.850000")).toBeTruthy();
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(1));
    const [west, south, east, north] = getMap.mock.calls[0][0]
      .split(",")
      .map(Number);
    expect(west).toBeLessThan(32.85);
    expect(east).toBeGreaterThan(32.85);
    expect(south).toBeLessThan(39.93);
    expect(north).toBeGreaterThan(39.93);
    expect(east - west).toBeLessThan(0.1);
    view.unmount();
  });

  it.each([
    "focusLat=NaN&focusLng=29",
    "focusLat=&focusLng=29",
    "focusLat=0&focusLng=0",
    "focusLat=41",
  ])("ignores invalid focus parameters: %s", async (params) => {
    getMap.mockResolvedValue({ items: [], truncated: false });
    const view = setup(`/map?${params}`);
    expect(view.container.querySelector(".map-focus-frame")).toBeNull();
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(1));
    const [west, south, east, north] = getMap.mock.calls[0][0]
      .split(",")
      .map(Number);
    expect(west).toBeLessThan(28.9784);
    expect(east).toBeGreaterThan(28.9784);
    expect(south).toBeLessThan(41.0082);
    expect(north).toBeGreaterThan(41.0082);
    view.unmount();
  });

  it("opens over Istanbul with OSM attribution at bottom right and queries the visible area", async () => {
    getMap.mockResolvedValue({ items: [], truncated: false });
    const view = setup();
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda konumlu iş emri bulunamadı."),
      ).toBeTruthy(),
    );
    expect(getMap).toHaveBeenCalledTimes(1);
    const values = getMap.mock.calls[0][0].split(",").map(Number);
    expect(values[0]).toBeLessThan(28.9784);
    expect(values[2]).toBeGreaterThan(28.9784);
    expect(values[1]).toBeLessThan(41.0082);
    expect(values[3]).toBeGreaterThan(41.0082);
    const attribution = screen.getByRole("link", { name: "OpenStreetMap" });
    expect(attribution.getAttribute("href")).toBe(
      "https://www.openstreetmap.org/copyright",
    );
    expect(attribution.closest(".leaflet-bottom.leaflet-right")).toBeTruthy();
    expect(
      view.container.querySelector(
        'img[src^="https://tile.openstreetmap.org/"]',
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "İstanbul'a dön" })).toBeTruthy();
    view.unmount();
  });

  it("iptalleri eski yanıttan gelse de pin ve sayaçtan çıkarır; tamamlananlar korunur", async () => {
    const open = {
      id: 1,
      code: "IE-OPEN",
      title: "Açık iş",
      priority: "MEDIUM" as const,
      status: "OPEN" as const,
      teamId: null,
      dueAt: "2099-01-01T00:00:00Z",
      isOverdue: false,
      address: null,
      location: { lat: 41.0082, lng: 28.9784 },
    };
    getMap.mockResolvedValue({
      items: [
        open,
        {
          ...open,
          id: 2,
          code: "IE-CANCELLED",
          status: "CANCELLED",
          location: { lat: 41.02, lng: 29.02 },
        },
        {
          ...open,
          id: 3,
          code: "IE-COMPLETED",
          status: "COMPLETED",
          location: { lat: 41.04, lng: 29.05 },
        },
      ],
      truncated: false,
    });
    const view = setup("/map?status=CANCELLED&status=OPEN");
    await screen.findByText("Görünen alanda 2 konumlu iş emri");
    expect(screen.getByRole("button", { name: "IE-OPEN · Orta" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "IE-COMPLETED · Orta" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /IE-CANCELLED/ })).toBeNull();
    expect(getMap.mock.calls[0][2]).toEqual({ status: ["OPEN"] });
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Durum" }));
    await screen.findByText("Tamamlandı");
    expect(screen.queryByText("İptal")).toBeNull();
    view.unmount();
  });

  it("warns for truncated responses and refreshes on demand", async () => {
    getMap
      .mockResolvedValueOnce({ items: [], truncated: true })
      .mockResolvedValue({ items: [], truncated: false });
    const view = setup();
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda çok fazla iş emri var, yakınlaştırın"),
      ).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda konumlu iş emri bulunamadı."),
      ).toBeTruthy(),
    );
    expect(getMap).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it("warns when zooming out too far, sends no oversized request and restores Istanbul from cache", async () => {
    getMap.mockResolvedValue({ items: [], truncated: false });
    const view = setup();
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda konumlu iş emri bulunamadı."),
      ).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda çok fazla iş emri var, yakınlaştırın"),
      ).toBeTruthy(),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 350));
    });
    expect(getMap).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "İstanbul'a dön" }));
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda konumlu iş emri bulunamadı."),
      ).toBeTruthy(),
    );
    expect(getMap).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it("shows request failures and allows retry without replacing the map", async () => {
    getMap
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ items: [], truncated: false });
    const view = setup();
    const canvas = view.container.querySelector(".leaflet-container");
    await waitFor(() =>
      expect(screen.getByText("Harita verileri yüklenemedi")).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() =>
      expect(
        screen.getByText("Bu alanda konumlu iş emri bulunamadı."),
      ).toBeTruthy(),
    );
    expect(view.container.querySelector(".leaflet-container")).toBe(canvas);
    view.unmount();
  });
  it("applies a shared filter to the API and pins, then clears it without remounting the map", async () => {
    const high = {
      id: 1,
      code: "IE-HIGH",
      title: "Acil bakım",
      priority: "HIGH" as const,
      status: "OPEN" as const,
      teamId: null,
      dueAt: "2020-01-01T00:00:00Z",
      isOverdue: true,
      address: null,
      location: { lat: 41.0082, lng: 28.9784 },
    };
    const low = {
      ...high,
      id: 2,
      code: "IE-LOW",
      priority: "LOW" as const,
      isOverdue: false,
      location: { lat: 41.04, lng: 29.05 },
    };
    getMap.mockImplementation(async (_bbox, _signal, filters) => ({
      items: filters?.priority === "HIGH" ? [high] : [high, low],
      truncated: false,
    }));
    const view = setup("/map?priority=HIGH&overdue=true");
    const canvas = view.container.querySelector(".leaflet-container");
    await screen.findByRole("button", { name: "IE-HIGH · Yüksek · Gecikmiş" });
    expect(getMap.mock.calls[0][2]).toEqual({
      priority: "HIGH",
      overdue: true,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Harita filtrelerini daralt" }),
    );
    expect(screen.getByText("Görünen alanda 1 konumlu iş emri")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Harita filtrelerini genişlet" }),
    );
    expect(screen.queryByRole("button", { name: "IE-LOW · Düşük" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtreleri sıfırla" }));
    await screen.findByRole("button", { name: "IE-LOW · Düşük" });
    expect(getMap.mock.calls[1][2]).toEqual({});
    expect(view.container.querySelector(".leaflet-container")).toBe(canvas);
    expect(
      screen.getByRole("complementary", { name: "Harita açıklaması" }),
    ).toBeTruthy();
    expect(screen.getByText("Kırmızı halka: gecikmiş iş emri")).toBeTruthy();
    view.unmount();
  });
  it("collapses filters without a request, retains their values and clears them while collapsed", async () => {
    getMap.mockResolvedValue({ items: [], truncated: false });
    const view = setup("/map?priority=HIGH&overdue=true");
    await screen.findByText("Bu alanda konumlu iş emri bulunamadı.");
    const canvas = view.container.querySelector(".leaflet-container");
    fireEvent.click(
      screen.getByRole("button", { name: "Harita filtrelerini daralt" }),
    );
    expect(
      screen.queryByRole("group", { name: "Harita filtreleri" }),
    ).toBeNull();
    expect(
      screen.getByText("Bu alanda konumlu iş emri bulunamadı."),
    ).toBeTruthy();
    expect(getMap).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Harita filtrelerini genişlet" }),
    );
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Yalnızca gecikenler",
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    expect(getMap).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Harita filtrelerini daralt" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Temizle" }));
    await waitFor(() => expect(getMap).toHaveBeenCalledTimes(2));
    expect(getMap.mock.calls[1][2]).toEqual({});
    expect(screen.queryByRole("button", { name: "Temizle" })).toBeNull();
    expect(view.container.querySelector(".leaflet-container")).toBe(canvas);
    view.unmount();
  });
});

it("dar ekranda filtreler kapalı başlar ve açıklama düğmeden açılır", async () => {
  const media = window.matchMedia("test");
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    ...media,
    matches: query.includes("max-width: 900px"),
  }));
  getMap.mockResolvedValue({ items: [], truncated: false });
  setup();
  const user = userEvent.setup();
  const expand = screen.getByRole("button", {
    name: "Harita filtrelerini genişlet",
  });
  expect(expand.getAttribute("aria-expanded")).toBe("false");
  await user.click(expand);
  expect(screen.getByRole("group", { name: "Harita filtreleri" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Harita açıklaması" }));
  expect(
    await screen.findByRole("complementary", { name: "Harita açıklaması" }),
  ).toBeTruthy();
});
