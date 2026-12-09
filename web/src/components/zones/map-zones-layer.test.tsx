import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BaseMap } from "../map/base-map";
import { MapZonesLayer } from "./map-zones-layer";
import { ZonePolygons } from "./zone-polygons";
import { zoneColor } from "../../utils/zone-geometry";
import type { TeamZone } from "../../api/zones.api";
const api = vi.hoisted(() => ({ all: vi.fn() }));
vi.mock("../../api/zones.api", async (original) => ({
  ...(await original<typeof import("../../api/zones.api")>()),
  getZones: api.all,
}));
const zone: TeamZone = {
  id: 1,
  teamId: 7,
  teamName: "Batı",
  area: {
    type: "Polygon",
    coordinates: [
      [
        [29, 41],
        [29.01, 41],
        [29.01, 41.01],
        [29, 41],
      ],
    ],
  },
  createdAt: "",
  updatedAt: "",
};
let client: QueryClient, map: L.Map;
function Probe() {
  const current = useMap();
  useEffect(() => {
    map = current;
  }, [current]);
  return null;
}
function setup() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BaseMap>
        <Probe />
        <MapZonesLayer />
      </BaseMap>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(L.Browser, "svg", { value: true, configurable: true });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(768);
  api.all.mockResolvedValue([
    zone,
    { ...zone, id: 2, teamId: 8, teamName: "Doğu" },
  ]);
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.restoreAllMocks();
});
describe("Harita bölge katmanı — gerçek Leaflet", () => {
  it("ekipleri farklı renklerde gösterir; katman kapatılıp açılırken harita korunur", async () => {
    const view = setup();
    await waitFor(() =>
      expect(view.container.querySelectorAll(".team-zone")).toHaveLength(2),
    );
    expect(
      view.container.querySelector(".team-zone-7")?.getAttribute("fill"),
    ).toBe(zoneColor(7));
    expect(
      view.container.querySelector(".team-zone-8")?.getAttribute("fill"),
    ).toBe(zoneColor(8));
    const canvas = map.getContainer(),
      bounds = map.getBounds().toBBoxString();
    fireEvent.click(screen.getByRole("checkbox", { name: "Bölgeler" }));
    await waitFor(() =>
      expect(view.container.querySelectorAll(".team-zone")).toHaveLength(0),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Bölgeler" }));
    await waitFor(() =>
      expect(view.container.querySelectorAll(".team-zone")).toHaveLength(2),
    );
    expect(map.getContainer()).toBe(canvas);
    expect(map.getBounds().toBBoxString()).toBe(bounds);
    view.unmount();
  });
  it("hover ekip adını metin olarak gösterir; HTML içerik çalıştırmaz", async () => {
    api.all.mockResolvedValue([
      { ...zone, teamName: "<img src=x onerror=alert(1)>" },
    ]);
    const view = setup();
    const path = await waitFor(() => {
      const path = view.container.querySelector(".team-zone-7");
      expect(path).toBeTruthy();
      return path!;
    });
    fireEvent.mouseOver(path);
    await waitFor(() =>
      expect(
        view.container.querySelector(".leaflet-tooltip")?.textContent,
      ).toBe("<img src=x onerror=alert(1)>"),
    );
    expect(view.container.querySelector(".leaflet-tooltip img")).toBeNull();
    view.unmount();
  });
  it("bölge hatası haritayı kaldırmaz; Yenile ile tekrar yüklenir", async () => {
    api.all
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue([zone]);
    const view = setup();
    await screen.findByText("Bölgeler yüklenemedi");
    const canvas = map.getContainer();
    fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
    await waitFor(() =>
      expect(view.container.querySelectorAll(".team-zone")).toHaveLength(1),
    );
    expect(map.getContainer()).toBe(canvas);
    view.unmount();
  });
  it("çizim ekranındaki diğer bölgeler soluktur ve tıklamayı yakalamaz", async () => {
    const view = render(
      <BaseMap>
        <ZonePolygons zones={[zone]} muted />
      </BaseMap>,
    );
    await waitFor(() =>
      expect(view.container.querySelector(".team-zone-7")).toBeTruthy(),
    );
    const path = view.container.querySelector(".team-zone-7")!;
    expect(path.getAttribute("fill-opacity")).toBe("0.06");
    expect(path.classList.contains("leaflet-interactive")).toBe(false);
    view.unmount();
  });
});
