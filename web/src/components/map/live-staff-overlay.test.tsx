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
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BaseMap } from "./base-map";
import { MapZonesLayer } from "../zones/map-zones-layer";
import { getLiveStaff, liveStaffKey } from "../../api/live-staff.api";
import type { LiveStaff } from "../../api/live-staff.api";
import { staffColor } from "../../utils/live-staff";
vi.mock("../../api/live-staff.api", async (original) => ({
  ...(await original<typeof import("../../api/live-staff.api")>()),
  getLiveStaff: vi.fn(),
}));
vi.mock("../../api/zones.api", async (original) => ({
  ...(await original<typeof import("../../api/zones.api")>()),
  getZones: vi.fn(async () => []),
}));
let client: QueryClient, map: L.Map;
const api = vi.mocked(getLiveStaff);
const row = (): LiveStaff => ({
  id: 1,
  firstName: "Ayşe",
  lastName: "İnce",
  teamId: 7,
  teamName: "Batı",
  location: { lat: 41.01, lng: 29 },
  recordedAt: new Date().toISOString(),
});
function Probe() {
  const current = useMap();
  useEffect(() => {
    map = current;
  }, [current]);
  return null;
}
function setup(teamId?: number) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (teamId?: number) => (
    <QueryClientProvider client={client}>
      <BaseMap>
        <Probe />
        <MapZonesLayer teamId={teamId} />
      </BaseMap>
    </QueryClientProvider>
  );
  return { ...render(tree(teamId)), tree };
}
beforeEach(() => {
  api.mockReset();
  api.mockResolvedValue([row()]);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(768);
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.restoreAllMocks();
});
it("gerçek Leaflet: katman açılır/kapanır; baş harfleri, ekip rengi ve hover bilgileri", async () => {
  const value = row();
  api.mockResolvedValue([value]);
  const view = setup();
  const control = screen.getByRole("checkbox", { name: "Canlı personel" });
  expect(api).not.toHaveBeenCalled();
  fireEvent.click(control);
  const marker = await screen.findByRole("button", { name: "Ayşe İnce" });
  expect(marker.textContent).toBe("Aİ");
  const expected = document.createElement("span");
  expected.style.backgroundColor = staffColor(value, Date.now());
  expect(marker.firstElementChild?.getAttribute("style")).toContain(
    expected.style.backgroundColor,
  );
  fireEvent.mouseOver(marker);
  await waitFor(() =>
    expect(
      view.container.querySelector(".leaflet-tooltip")?.textContent,
    ).toContain("Batı"),
  );
  expect(
    view.container.querySelector(".leaflet-tooltip")?.textContent,
  ).toContain("0 dk önce");
  const canvas = map.getContainer(),
    center = map.getCenter();
  fireEvent.click(control);
  await waitFor(() =>
    expect(view.container.querySelectorAll(".live-staff-pin")).toHaveLength(0),
  );
  fireEvent.click(control);
  await screen.findByRole("button", { name: "Ayşe İnce" });
  expect(map.getContainer()).toBe(canvas);
  expect(map.getCenter()).toEqual(center);
});
it("yeni veri aynı işareti yeni konuma taşır; ekip değişince eski pin kaybolur", async () => {
  const view = setup(7);
  fireEvent.click(screen.getByRole("checkbox", { name: "Canlı personel" }));
  await screen.findByRole("button", { name: "Ayşe İnce" });
  api.mockResolvedValue([{ ...row(), location: { lat: 41.02, lng: 29.02 } }]);
  await client.invalidateQueries({ queryKey: liveStaffKey(7) });
  await waitFor(() => {
    let found = false;
    map.eachLayer((layer) => {
      if (layer instanceof L.Marker && layer.options.title === "Ayşe İnce") {
        expect(layer.getLatLng()).toEqual(L.latLng(41.02, 29.02));
        found = true;
      }
    });
    expect(found).toBe(true);
  });
  api.mockResolvedValue([{ ...row(), id: 2, firstName: "Mehmet", teamId: 8 }]);
  view.rerender(view.tree(8));
  await screen.findByRole("button", { name: "Mehmet İnce" });
  expect(screen.queryByRole("button", { name: "Ayşe İnce" })).toBeNull();
  expect(api.mock.calls.at(-1)?.[0]).toBe(8);
});
it("eski konum gri, offline kayıt gizli ve tooltip HTML çalıştırmaz", async () => {
  const name = "<img src=x onerror=alert(1)>";
  api.mockResolvedValue([
    {
      ...row(),
      firstName: name,
      recordedAt: new Date(Date.now() - 181000).toISOString(),
    },
    {
      ...row(),
      id: 2,
      firstName: "Offline",
      recordedAt: new Date(Date.now() - 480000).toISOString(),
    },
  ]);
  const view = setup();
  fireEvent.click(screen.getByRole("checkbox", { name: "Canlı personel" }));
  const marker = await screen.findByRole("button", { name: `${name} İnce` });
  expect(view.container.querySelectorAll(".live-staff-pin")).toHaveLength(1);
  expect(marker.firstElementChild?.getAttribute("style")).toContain(
    "rgb(107, 114, 128)",
  );
  fireEvent.mouseOver(marker);
  await waitFor(() =>
    expect(
      view.container.querySelector(".leaflet-tooltip")?.textContent,
    ).toContain(name),
  );
  expect(view.container.querySelector(".leaflet-tooltip img")).toBeNull();
});
it("katman hatası iş emri haritasını kaldırmaz ve Yenile toparlar", async () => {
  api.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
  const view = setup();
  fireEvent.click(screen.getByRole("checkbox", { name: "Canlı personel" }));
  expect(await screen.findByText("Canlı personel yüklenemedi")).toBeTruthy();
  expect(map.getContainer()).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Yenile" }));
  expect(
    await screen.findByText("Çevrimiçi personel bulunamadı."),
  ).toBeTruthy();
  expect(view.container.querySelector(".leaflet-container")).toBe(
    map.getContainer(),
  );
});
