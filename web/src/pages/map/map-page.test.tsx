import { MemoryRouter } from "react-router-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapPage } from "./map-page";
import { getWorkOrderMap } from "../../api/work-order-map";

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
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(768);
});
afterEach(() => {
  client?.clear();
  vi.restoreAllMocks();
});

describe("map page with Leaflet", () => {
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
