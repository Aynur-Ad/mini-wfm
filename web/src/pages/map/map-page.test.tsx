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

vi.mock("../../api/work-order-map", () => ({ getWorkOrderMap: vi.fn() }));
const getMap = vi.mocked(getWorkOrderMap);
let client: QueryClient;

function setup() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MapPage />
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
});
