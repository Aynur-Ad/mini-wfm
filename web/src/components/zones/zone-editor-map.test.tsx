import { useEffect, useState } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ZonePolygon } from "../../utils/zone-geometry";
import { ZoneEditorMap } from "./zone-editor-map";
let map: L.Map;
function Probe() {
  const current = useMap();
  useEffect(() => {
    map = current;
  }, [current]);
  return null;
}
vi.mock("../map/base-map", async (original) => {
  const { BaseMap } = await original<typeof import("../map/base-map")>();
  return {
    BaseMap: ({ children, ...props }: Parameters<typeof BaseMap>[0]) => (
      <BaseMap {...props}>
        <Probe />
        {children}
      </BaseMap>
    ),
  };
});
const area: ZonePolygon = {
  type: "Polygon",
  coordinates: [
    [
      [29, 41],
      [29.01, 41],
      [29.01, 41.01],
      [29, 41.01],
      [29, 41],
    ],
  ],
};
function Harness({
  initial = area,
  admin = true,
  disabled = false,
}: {
  initial?: ZonePolygon | null;
  admin?: boolean;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <ZoneEditorMap
        value={value}
        otherZones={[]}
        canManage={admin}
        disabled={disabled}
        onChange={setValue}
      />
      <output data-testid="geometry">{JSON.stringify(value)}</output>
    </>
  );
}
function vertices() {
  const result: L.Marker[] = [];
  map.eachLayer((layer) => {
    if (layer instanceof L.Marker) result.push(layer);
  });
  return result;
}
beforeEach(() => {
  Object.defineProperty(L.Browser, "svg", { value: true, configurable: true });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(768);
});
describe("Gerçek Leaflet.draw bölge düzenleyicisi", () => {
  it("viewer için araçlar görünmez; kaydedilmiş poligon çizilir", async () => {
    const view = render(<Harness admin={false} />);
    await waitFor(() =>
      expect(view.container.querySelector(".editable-team-zone")).toBeTruthy(),
    );
    expect(screen.queryByRole("button", { name: "Bölge çiz" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Köşeleri düzenle" }),
    ).toBeNull();
    view.unmount();
  });
  it("çizim olayı GeoJSON boylam/enlem sırasıyla taslağa aktarılır", async () => {
    const view = render(<Harness initial={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Bölge çiz" }));
    expect(
      screen.getByRole("button", { name: "Çizimi iptal et" }),
    ).toBeTruthy();
    const layer = L.polygon([
      [41, 29],
      [41, 29.01],
      [41.01, 29.01],
      [41.01, 29],
    ]);
    act(() => {
      map.fire(L.Draw.Event.CREATED, { layer, layerType: "polygon" });
    });
    expect(JSON.parse(screen.getByTestId("geometry").textContent!)).toEqual(
      area,
    );
    await waitFor(() =>
      expect(view.container.querySelector(".editable-team-zone")).toBeTruthy(),
    );
    view.unmount();
  });
  it("köşe sürükleme GeoJSONu günceller ve mevcut delik halkalarını korur", async () => {
    const withHole: ZonePolygon = {
      ...area,
      coordinates: [
        ...area.coordinates,
        [
          [29.002, 41.002],
          [29.004, 41.002],
          [29.004, 41.004],
          [29.002, 41.002],
        ],
      ],
    };
    const view = render(<Harness initial={withHole} />);
    fireEvent.click(screen.getByRole("button", { name: "Köşeleri düzenle" }));
    await waitFor(() => expect(vertices().length).toBeGreaterThan(7));
    const marker = vertices().find(
      (vertex) =>
        vertex.getLatLng().lat === 41 && vertex.getLatLng().lng === 29.01,
    )!;
    expect(marker).toBeTruthy();
    act(() => {
      marker.setLatLng([41.001, 29.012]);
      marker.fire("drag");
      marker.fire("dragend");
    });
    await waitFor(() =>
      expect(
        JSON.parse(screen.getByTestId("geometry").textContent!)
          .coordinates[0][1],
      ).toEqual([29.012, 41.001]),
    );
    expect(
      JSON.parse(screen.getByTestId("geometry").textContent!).coordinates[1],
    ).toEqual(withHole.coordinates[1]);
    fireEvent.click(screen.getByRole("button", { name: "Düzenlemeyi bitir" }));
    await waitFor(() => expect(vertices()).toHaveLength(0));
    view.unmount();
  });
  it("çizimi iptal etmek kaydedilmiş alanı korur; temizlemek yalnızca taslağı kaldırır", async () => {
    const view = render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden çiz" }));
    fireEvent.click(screen.getByRole("button", { name: "Çizimi iptal et" }));
    expect(JSON.parse(screen.getByTestId("geometry").textContent!)).toEqual(
      area,
    );
    fireEvent.click(screen.getByRole("button", { name: "Çizimi temizle" }));
    expect(screen.getByTestId("geometry").textContent).toBe("null");
    view.unmount();
  });
  it("kayıt sürerken çizim ve düzenleme araçları devre dışıdır", () => {
    const view = render(<Harness disabled />);
    expect(
      screen.getByRole("button", { name: "Köşeleri düzenle" }),
    ).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Yeniden çiz" })).toHaveProperty(
      "disabled",
      true,
    );
    view.unmount();
  });
});
