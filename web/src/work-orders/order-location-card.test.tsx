import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrderLocationCard } from "./order-location-card";
import type { WorkOrder } from "./work-orders";

const order: WorkOrder = {
  id: 18,
  code: "IE-18",
  title: "Bakım",
  description: null,
  status: "OPEN",
  priority: "MEDIUM",
  dueAt: "2099-01-01T00:00:00Z",
  teamId: null,
  version: 1,
  location: { lat: 39.93, lng: 32.85 },
  address: "Çankaya, Ankara",
};

function Destination() {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}
function setup(value = order) {
  return render(
    <MemoryRouter initialEntries={["/work-orders/18"]}>
      <Routes>
        <Route
          path="/work-orders/:id"
          element={<OrderLocationCard order={value} />}
        />
        <Route path="/map" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(240);
});

describe("work order location navigation", () => {
  it.each(["Haritada görüntüle", "Çankaya, Ankara", /Enlem:/])(
    "links %s to the exact location",
    (name) => {
      setup();
      fireEvent.click(screen.getByRole("link", { name }));
      expect(screen.getByRole("status").textContent).toBe(
        "/map?focusLat=39.93&focusLng=32.85",
      );
    },
  );

  it("opens the main map when the mini map marker is clicked", async () => {
    setup();
    fireEvent.click(await screen.findByTitle("IE-18"));
    expect(screen.getByRole("status").textContent).toContain(
      "focusLat=39.93&focusLng=32.85",
    );
  });

  it("keeps zoom controls local and opens the main map on background click", async () => {
    const view = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Zoom in" }));
    expect(screen.getByRole("heading", { name: "Konum" })).toBeTruthy();
    fireEvent.click(view.container.querySelector(".leaflet-container")!);
    expect(screen.getByRole("status").textContent).toContain("focusLat=39.93");
  });

  it("omits the card when there is no location", () => {
    setup({ ...order, location: null });
    expect(
      screen.queryByRole("link", { name: "Haritada görüntüle" }),
    ).toBeNull();
  });
});
