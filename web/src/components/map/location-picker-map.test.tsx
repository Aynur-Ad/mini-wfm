import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import L from "leaflet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationPickerMap } from "./location-picker-map";
import type { GeoPoint } from "../../utils/location";

let mapSpy: ReturnType<typeof vi.spyOn>;
function Harness({ disabled = false }: { disabled?: boolean }) {
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [focus, setFocus] = useState<GeoPoint | null>(null);
  return (
    <>
      <LocationPickerMap
        value={point}
        focus={focus}
        priority="HIGH"
        disabled={disabled}
        onChange={setPoint}
      />
      <output data-testid="point">{JSON.stringify(point)}</output>
      <button
        onClick={() => {
          setPoint({ lat: 40.98, lng: 29.08 });
          setFocus({ lat: 40.98, lng: 29.08 });
        }}
      >
        Adres sonucu
      </button>
      <button
        onClick={() => {
          setPoint(null);
          setFocus(null);
        }}
      >
        Kaldır
      </button>
    </>
  );
}
function currentMap() {
  return mapSpy.mock.contexts[0] as L.Map;
}
function marker() {
  let result!: L.Marker;
  currentMap().eachLayer((layer) => {
    if (layer instanceof L.Marker) result = layer;
  });
  return result;
}
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(760);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(280);
  mapSpy = vi.spyOn(L.Map.prototype, "addLayer");
});
afterEach(() => vi.restoreAllMocks());

describe("editable location map", () => {
  it("selects coordinates on click and updates them by dragging the same pin", async () => {
    const view = render(<Harness />);
    await waitFor(() => expect(currentMap()).toBeTruthy());
    const map = currentMap();
    act(() => {
      map.fire("click", { latlng: L.latLng(41.037123456, 28.985712345) });
    });
    expect(screen.getByTestId("point").textContent).toBe(
      '{"lat":41.037123,"lng":28.985712}',
    );
    expect(
      await screen.findByRole("button", { name: "Seçilen konum" }),
    ).toBeTruthy();
    expect(marker().dragging?.enabled()).toBe(true);
    act(() => {
      marker().setLatLng([41.04, 29.01]);
      marker().fire("dragend");
    });
    expect(screen.getByTestId("point").textContent).toBe(
      '{"lat":41.04,"lng":29.01}',
    );
    expect(currentMap()).toBe(map);
    view.unmount();
  });
  it("centers a chosen result and removes its pin without remounting the map", async () => {
    const view = render(<Harness />);
    await waitFor(() => expect(currentMap()).toBeTruthy());
    const map = currentMap();
    fireEvent.click(screen.getByRole("button", { name: "Adres sonucu" }));
    await screen.findByRole("button", { name: "Seçilen konum" });
    expect(map.getCenter().lat).toBeCloseTo(40.98);
    expect(map.getCenter().lng).toBeCloseTo(29.08);
    expect(map.getZoom()).toBeGreaterThanOrEqual(15);
    fireEvent.click(screen.getByRole("button", { name: "Kaldır" }));
    expect(screen.queryByRole("button", { name: "Seçilen konum" })).toBeNull();
    expect(screen.getByTestId("point").textContent).toBe("null");
    expect(currentMap()).toBe(map);
    view.unmount();
  });
  it("does not change coordinates while the form is saving", async () => {
    const view = render(<Harness disabled />);
    await waitFor(() => expect(currentMap()).toBeTruthy());
    act(() => {
      currentMap().fire("click", { latlng: L.latLng(41, 29) });
    });
    expect(screen.getByTestId("point").textContent).toBe("null");
    fireEvent.click(screen.getByRole("button", { name: "Adres sonucu" }));
    await screen.findByRole("button", { name: "Seçilen konum" });
    expect(marker().dragging?.enabled()).toBe(false);
    act(() => {
      marker().setLatLng([41.1, 29.1]);
      marker().fire("dragend");
    });
    expect(screen.getByTestId("point").textContent).toBe(
      '{"lat":40.98,"lng":29.08}',
    );
    view.unmount();
  });
});
