import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppLayout } from "./app-layout";

vi.mock("../auth/use-session", () => ({
  roleLabels: { VIEWER: "Görüntüleyici" },
  useSession: () => ({
    account: { data: { username: "viewer", role: "VIEWER" } },
  }),
}));
vi.mock("../catalog/catalog-sync", () => ({
  CatalogSync: ({ children }: { children: ReactNode }) => children,
}));

describe("map navigation", () => {
  it("provides the map to viewers, keeps the top bar and restores normal layout on exit", async () => {
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<p>Dashboard content</p>} />
              <Route path="/map" element={<p>Map content</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    expect(view.container.querySelector(".workspace-map-content")).toBeNull();
    await user.click(screen.getByRole("button", { name: "İş yönetimi" }));
    fireEvent.click(screen.getByRole("link", { name: "Harita" }));
    expect(await screen.findByText("Map content")).toBeTruthy();
    expect(
      view.container.querySelector(
        ".workspace-layout-map .workspace-map-content",
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Hesabım · viewer" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Genel bakış" }));
    expect(await screen.findByText("Dashboard content")).toBeTruthy();
    expect(view.container.querySelector(".workspace-layout-map")).toBeNull();
    expect(view.container.querySelector(".workspace-map-content")).toBeNull();
    view.unmount();
    client.clear();
  });
});
