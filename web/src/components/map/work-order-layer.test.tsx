import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useEffect } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BaseMap } from "./base-map";
import { WorkOrderLayer } from "./work-order-layer";
import type { WorkOrderMapItem } from "../../api/work-order-map";
import { priorityVisuals } from "../../work-orders/priority-visuals";

let map: L.Map;
function Probe() {
  const current = useMap();
  useEffect(() => {
    map = current;
  }, [current]);
  return null;
}
function Destination() {
  const location = useLocation();
  return (
    <output data-testid="origin">{location.state?.ekiperaReturn?.url}</output>
  );
}
function item(id: number, lng = 28.9784): WorkOrderMapItem {
  return {
    id,
    code: `IE-${id}`,
    title: `İş emri ${id}`,
    location: { lat: 41.0082, lng },
    status: "OPEN",
    priority: "HIGH",
    teamId: 7,
    dueAt: "2020-01-01T00:00:00Z",
    isOverdue: true,
    address: null,
  };
}
const team = {
  id: 7,
  name: "Saha Ekibi",
  isActive: true,
  description: null,
  createdAt: "",
  updatedAt: "",
};
function Content({
  items,
  onAssign,
}: {
  items: WorkOrderMapItem[];
  onAssign?: (item: WorkOrderMapItem) => void;
}) {
  return (
    <MemoryRouter initialEntries={["/map?priority=HIGH"]}>
      <Routes>
        <Route
          path="/map"
          element={
            <BaseMap>
              <Probe />
              <WorkOrderLayer
                items={items}
                teams={[team]}
                onAssign={onAssign}
              />
            </BaseMap>
          }
        />
        <Route path="/work-orders/:id" element={<Destination />} />
      </Routes>
    </MemoryRouter>
  );
}
function group() {
  let result!: L.MarkerClusterGroup;
  map.eachLayer((layer) => {
    if (layer instanceof L.MarkerClusterGroup) result = layer;
  });
  return result;
}
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1024);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(768);
});
afterEach(() => vi.restoreAllMocks());

describe("real Leaflet marker layer", () => {
  it.each([
    "OPEN",
    "ASSIGNED",
    "IN_PROGRESS",
    "COMPLETED",
    "CANCELLED",
  ] as const)(
    "%s pininde atama durumu iş kuralıyla uyumludur",
    async (status) => {
      const assign = vi.fn(),
        row = { ...item(1), status };
      const view = render(<Content items={[row]} onAssign={assign} />);
      fireEvent.click(
        await screen.findByRole("button", { name: "IE-1 · Yüksek · Gecikmiş" }),
      );
      await screen.findByText("İş emri 1");
      if (status === "OPEN") {
        fireEvent.click(screen.getByRole("button", { name: "Ata" }));
        expect(assign).toHaveBeenCalledWith(row);
      } else expect(screen.queryByRole("button", { name: "Ata" })).toBeNull();
      view.unmount();
    },
  );
  it("clusters nearby pins with a count and separates them on zoom", async () => {
    const rows = [item(1), item(2, 28.9786)];
    const view = render(<Content items={rows} />);
    await waitFor(() =>
      expect(
        view.container.querySelector(".work-order-cluster")?.textContent,
      ).toBe("2"),
    );
    expect(group().getLayers()).toHaveLength(2);
    act(() => {
      map.setZoom(19, { animate: false });
    });
    await waitFor(() =>
      expect(view.container.querySelectorAll(".work-order-pin")).toHaveLength(
        2,
      ),
    );
    expect(view.container.querySelector(".work-order-cluster")).toBeNull();
    view.unmount();
  });
  it("uses the existing PNG and color, marks overdue pins and preserves origin in the detail link", async () => {
    const view = render(<Content items={[item(1)]} />);
    const pin = await screen.findByRole("button", {
      name: "IE-1 · Yüksek · Gecikmiş",
    });
    expect(pin.classList.contains("is-overdue")).toBe(true);
    const body = pin.querySelector<HTMLElement>(".work-order-pin-body")!;
    expect(body.dataset.priority).toBe("HIGH");
    expect(body.style.borderColor).toBe("rgb(181, 71, 8)");
    expect(body.querySelector("img")?.getAttribute("src")).toBe(
      priorityVisuals.HIGH.icon,
    );
    fireEvent.click(pin);
    expect(await screen.findByText("İş emri 1")).toBeTruthy();
    expect(screen.getByText("Saha Ekibi", { exact: false })).toBeTruthy();
    expect(
      view.container.querySelector(
        '.work-order-map-popup [data-status="OPEN"]',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ata" })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Detaya git" }));
    expect((await screen.findByTestId("origin")).textContent).toBe(
      "/map?priority=HIGH",
    );
    view.unmount();
  });
  it("removes old cluster members after filtering, handles unassigned orders and escapes popup text", async () => {
    const view = render(<Content items={[item(1), item(2)]} />);
    await waitFor(() => expect(group().getLayers()).toHaveLength(2));
    const single = {
      ...item(2),
      teamId: null,
      title: '<img src=x onerror="alert(1)">',
      isOverdue: false,
      priority: "LOW" as const,
    };
    view.rerender(<Content items={[single]} />);
    await waitFor(() => expect(group().getLayers()).toHaveLength(1));
    const pin = await screen.findByRole("button", { name: "IE-2 · Düşük" });
    expect(pin.classList.contains("is-overdue")).toBe(false);
    fireEvent.click(pin);
    expect(await screen.findByText(single.title)).toBeTruthy();
    expect(
      view.container.querySelector(".work-order-map-popup img[src=x]"),
    ).toBeNull();
    expect(screen.getByText("Ekip: Atanmamış")).toBeTruthy();
    view.rerender(<Content items={[]} />);
    await waitFor(() => expect(group().getLayers()).toHaveLength(0));
    expect(
      view.container.querySelector(".work-order-pin, .work-order-cluster"),
    ).toBeNull();
    view.unmount();
  });
  it("clusters the API maximum of 2,000 pins with the correct total", async () => {
    const view = render(
      <Content items={Array.from({ length: 2000 }, (_, i) => item(i + 1))} />,
    );
    await waitFor(
      () =>
        expect(
          view.container.querySelector(".work-order-cluster")?.textContent,
        ).toBe("2000"),
      { timeout: 10000 },
    );
    expect(group().getLayers()).toHaveLength(2000);
    view.unmount();
  });
  it("uses graduated cluster sizes for small, medium and large groups", async () => {
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => item(i + 1, 28.9)),
      ...Array.from({ length: 18 }, (_, i) => item(i + 10, 28.98)),
      ...Array.from({ length: 150 }, (_, i) => item(i + 100, 29.06)),
    ];
    const view = render(<Content items={rows} />);
    await waitFor(() =>
      expect(
        view.container.querySelectorAll(".work-order-cluster"),
      ).toHaveLength(3),
    );
    for (const [tier, count, size] of [
      ["small", "4", "36px"],
      ["medium", "18", "44px"],
      ["large", "150", "52px"],
    ]) {
      const cluster = view.container.querySelector<HTMLElement>(
        `.cluster-${tier}`,
      )!;
      expect(
        cluster.querySelector(".work-order-cluster-count")?.textContent,
      ).toBe(count);
      expect(cluster.style.width).toBe(size);
      expect(cluster.style.height).toBe(size);
    }
    view.unmount();
  });
});
