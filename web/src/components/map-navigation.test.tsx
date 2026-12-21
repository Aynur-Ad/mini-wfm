import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import energyHeader from "../assets/energy-header.svg";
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
    await user.click(screen.getByRole("button", { name: "Ana menü" }));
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
    fireEvent.click(screen.getByRole("link", { name: "Ana Sayfa" }));
    expect(await screen.findByText("Dashboard content")).toBeTruthy();
    expect(view.container.querySelector(".workspace-layout-map")).toBeNull();
    expect(view.container.querySelector(".workspace-map-content")).toBeNull();
    view.unmount();
    client.clear();
  });
  it("changes the sidebar only through the menu button, never hover, blur or navigation", async () => {
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route
                path="/dashboard"
                element={<button>İçerik alanı</button>}
              />
              <Route path="/map" element={<p>Map content</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const menu = screen.getByRole("navigation", { name: "Ana menü" });
    const toggle = screen.getByRole("button", { name: "Ana menü" });
    const category = screen.getByRole("button", { name: "İş yönetimi" });
    fireEvent.pointerEnter(menu, { pointerType: "mouse" });
    fireEvent.mouseEnter(menu);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(within(menu).queryByRole("link", { name: "Harita" })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.pointerLeave(menu, { pointerType: "mouse" });
    fireEvent.blur(menu, {
      relatedTarget: screen.getByRole("button", { name: "İçerik alanı" }),
    });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(category);
    fireEvent.click(screen.getByRole("link", { name: "Harita" }));
    await screen.findByText("Map content");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(
      view.container.querySelector(".workspace-layout.nav-open"),
    ).toBeTruthy();
    expect(view.container.querySelector(".nav-shade")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    view.unmount();
    client.clear();
  });
  it("toggles category contents with clicks while preserving the open sidebar", () => {
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AppLayout />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ana menü" }));
    const category = screen.getByRole("button", { name: "İş yönetimi" });
    fireEvent.click(category);
    expect(screen.getByRole("link", { name: "Harita" })).toBeTruthy();
    fireEvent.pointerEnter(
      screen.getByRole("button", { name: "Organizasyon" }),
      { pointerType: "mouse" },
    );
    expect(screen.getByRole("link", { name: "Harita" })).toBeTruthy();
    fireEvent.click(category);
    expect(screen.queryByRole("link", { name: "Harita" })).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Ana menü" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    view.unmount();
    client.clear();
  });
  it("opens a right flyout on a collapsed category and navigates without expanding the rail", async () => {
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
    const toggle = screen.getByRole("button", { name: "Ana menü" });
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Organizasyon" }));
    expect(screen.getByRole("menu", { name: "Organizasyon" })).toBeTruthy();
    fireEvent.mouseEnter(screen.getByRole("button", { name: "İş yönetimi" }));
    const flyout = screen.getByRole("menu", { name: "İş yönetimi" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(view.container.querySelector(".nav-open")).toBeNull();
    await user.hover(flyout);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.getByRole("menu", { name: "İş yönetimi" })).toBeTruthy();
    await user.click(within(flyout).getByRole("menuitem", { name: "Harita" }));
    await screen.findByText("Map content");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "İş yönetimi" })).toBeNull(),
    );
    expect(
      view.container.querySelector<HTMLElement>(".workspace-header-visual")
        ?.style.backgroundImage,
    ).toContain(energyHeader);
    expect(
      screen.getByRole("button", { name: "Hesabım · viewer" }),
    ).toBeTruthy();
    view.unmount();
    client.clear();
  });
  it("supports focusing a collapsed category and closes its flyout when the rail expands", async () => {
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AppLayout />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.focus(screen.getByRole("button", { name: "Organizasyon" }));
    const flyout = await screen.findByRole("menu", { name: "Organizasyon" });
    expect(
      within(flyout).getByRole("menuitem", { name: "Ekipler" }),
    ).toBeTruthy();
    expect(
      within(flyout).getByRole("menuitem", { name: "Personeller" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ana menü" }));
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Organizasyon" })).toBeNull(),
    );
    expect(
      screen
        .getByRole("button", { name: "Ana menü" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    view.unmount();
    client.clear();
  });
});

it("opens the category from the keyboard and restores focus on Escape", async () => {
  const client = new QueryClient();
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AppLayout />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const trigger = screen.getByRole("button", { name: "Organizasyon" });
  trigger.focus();
  await user.keyboard("{ArrowRight}");
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Ekipler" }),
    ),
  );
  await user.keyboard("{ArrowDown}");
  expect(document.activeElement).toBe(
    screen.getByRole("menuitem", { name: "Personeller" }),
  );
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  view.unmount();
  client.clear();
});
