import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { describe, expect, it } from "vitest";
import { NavigationProvider } from "./navigation-provider";
import { usePageState } from "./use-page-state";
import { readReturnInfo } from "./navigation-state";
import { PageHeader } from "../components/page-header";
import { ReturnLink } from "../components/return-link";
import { BackNavigation } from "../components/back-navigation";

function Directory() {
  const [view, setView] = usePageState("test-list", { search: "", page: 1 });
  return (
    <>
      <h1>Liste</h1>
      <input
        aria-label="Ara"
        value={view.search}
        onChange={(e) => setView((old) => ({ ...old, search: e.target.value }))}
      />
      <button onClick={() => setView((old) => ({ ...old, page: 2 }))}>
        İkinci sayfa
      </button>
      <output>Sayfa {view.page}</output>
      <ReturnLink to="/teams/1">Ekibi aç</ReturnLink>
    </>
  );
}
function Team() {
  return (
    <>
      <PageHeader
        title="Bakım Ekibi"
        crumbs={[{ label: "Ekipler", to: "/teams" }, { label: "Bakım Ekibi" }]}
        back="smart"
      />
      <ReturnLink to="/workforce-users/2">Personeli aç</ReturnLink>
    </>
  );
}
function Person() {
  return <PageHeader title="Ahmet Yılmaz" back="smart" />;
}
function Location() {
  const location = useLocation();
  return (
    <output data-testid="url">
      {location.pathname + location.search + location.hash}
    </output>
  );
}
function setup(
  entry:
    string | { pathname: string; state: unknown } = "/teams?active=true#list",
) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <NavigationProvider>
        <Location />
        <Routes>
          <Route
            path="/teams"
            element={
              <>
                <Directory />
                <Outlet />
              </>
            }
          >
            <Route path=":id" element={<Team />} />
          </Route>
          <Route path="/workforce-users/:id" element={<Person />} />
          <Route
            path="/profile"
            element={<PageHeader title="Profil" back="home" />}
          />
          <Route path="/dashboard" element={<h1>Ana sayfa</h1>} />
        </Routes>
      </NavigationProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
describe("Smart return navigation", () => {
  it("returns through cross-module details and restores filters, page and URL", async () => {
    const user = setup();
    await user.type(screen.getByRole("textbox", { name: "Ara" }), "Bakım");
    await user.click(screen.getByRole("button", { name: "İkinci sayfa" }));
    await user.click(screen.getByRole("link", { name: "Ekibi aç" }));
    expect(
      (screen.getByRole("textbox", { name: "Ara" }) as HTMLInputElement).value,
    ).toBe("Bakım");
    await user.click(screen.getByRole("link", { name: "Personeli aç" }));
    await user.click(screen.getByRole("button", { name: "Geri dön" }));
    expect(screen.getByRole("heading", { name: "Bakım Ekibi" })).toBeTruthy();
    expect(
      (screen.getByRole("textbox", { name: "Ara" }) as HTMLInputElement).value,
    ).toBe("Bakım");
    expect(screen.getByText("Sayfa 2")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Geri dön" }));
    expect(screen.getByTestId("url").textContent).toBe(
      "/teams?active=true#list",
    );
    expect(screen.queryByRole("heading", { name: "Bakım Ekibi" })).toBeNull();
    expect(screen.getByText("Sayfa 2")).toBeTruthy();
  });
  it("uses dashboard for a directly opened detail", async () => {
    const user = setup("/teams/1");
    await user.click(screen.getByRole("button", { name: "Genel bakışa dön" }));
    expect(screen.getByRole("heading", { name: "Ana sayfa" })).toBeTruthy();
  });
  it("ignores stale origin metadata from a previous browser session", async () => {
    const user = setup({
      pathname: "/teams/1",
      state: {
        wfmReturn: { key: "old-session", url: "/teams", views: {} },
      },
    });
    await user.click(screen.getByRole("button", { name: "Genel bakışa dön" }));
    expect(screen.getByTestId("url").textContent).toBe("/dashboard");
  });
  it("provides dashboard breadcrumbs and explicit home return on profile", async () => {
    const user = setup("/profile");
    expect(
      screen.getByRole("link", { name: "Ana Sayfa" }).getAttribute("href"),
    ).toBe("/dashboard");
    expect(
      screen.getByText("Profil", { selector: 'span[aria-current="page"]' }),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Genel bakışa dön" }));
    expect(screen.getByTestId("url").textContent).toBe("/dashboard");
  });
  it("runs a local form return without leaving the current screen", async () => {
    let closed = false;
    render(
      <MemoryRouter>
        <BackNavigation
          onBack={() => {
            closed = true;
          }}
        />
      </MemoryRouter>,
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Geri dön" }));
    expect(closed).toBe(true);
  });
  it("reads legacy history without bypassing return URL checks", () => {
    const origin = { key: "old", url: "/teams", views: {} };
    expect(readReturnInfo({ ekiperaReturn: origin })).toEqual(origin);
    expect(readReturnInfo({ ekiperaReturn: { ...origin, url: "//invalid" } })).toBeUndefined();
    expect(readReturnInfo({ wfmReturn: null, ekiperaReturn: origin })).toBeUndefined();
  });
  it("rejects invalid return metadata", () => {
    expect(
      readReturnInfo({
        wfmReturn: { key: "bad", url: "//other.example", views: {} },
      }),
    ).toBeUndefined();
    expect(
      readReturnInfo({
        wfmReturn: { key: "bad", url: "/teams", views: { "/teams": 1 } },
      }),
    ).toBeUndefined();
  });
});
