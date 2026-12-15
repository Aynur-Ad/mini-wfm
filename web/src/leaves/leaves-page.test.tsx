import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { LeavesPage, LeaveDetailPage, PersonLeaves } from "./leaves-page";
const mock = vi.hoisted(() => ({
  role: "ADMIN",
  list: vi.fn(),
  find: vi.fn(),
  create: vi.fn(),
  decide: vi.fn(),
  people: vi.fn(),
}));
vi.mock("../auth/use-session", () => ({
  useSession: () => ({
    account: { data: { id: 1, username: "admin", role: mock.role } },
  }),
}));
vi.mock("../api/http", () => ({ http: { get: mock.people } }));
vi.mock("./leaves.api", async (original) => ({
  ...(await original<typeof import("./leaves.api")>()),
  getLeaves: mock.list,
  getLeave: mock.find,
  createLeave: mock.create,
  decideLeave: mock.decide,
}));
const row = {
  id: 7,
  workforceUserId: 7,
  personName: "Ada Test",
  type: "SICK",
  startDate: "2026-12-15",
  endDate: "2026-12-16",
  workdays: 2,
  reason: null,
  status: "PENDING",
  createdByName: "admin",
  decisionNote: null,
};
function Location() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname + location.search}
    </output>
  );
}
function show(url = "/leaves") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[url]}>
      <QueryClientProvider client={client}>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <Location />
          <Routes>
            <Route path="/leaves" element={<LeavesPage />} />
            <Route path="/leaves/:id" element={<LeaveDetailPage />} />
            <Route
              path="/workforce-users/7"
              element={<PersonLeaves id={7} />}
            />
          </Routes>
        </ConfigProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.removeItem("mini-wfm-language");
  mock.role = "ADMIN";
  mock.list.mockResolvedValue({ data: [row], total: 40, page: 1, limit: 10 });
  mock.find.mockResolvedValue(row);
  mock.people.mockResolvedValue({
    data: { data: [{ id: 7, firstName: "Ada", lastName: "Test" }], total: 1 },
  });
  mock.create.mockResolvedValue({ ...row, id: 8 });
  mock.decide.mockResolvedValue({ ...row, status: "REJECTED" });
});
describe("MWFM65 UI preserves leave workflows", () => {
  it("returns from detail to the same filtered list", async () => {
    const user = userEvent.setup();
    show("/leaves?status=PENDING&page=2");
    await user.click(
      await screen.findByRole("link", { name: "Detaya git: Ada Test" }),
    );
    await screen.findByRole("heading", { name: "İzin talebi detayı" });
    await user.click(screen.getByRole("link", { name: "İzinlere dön" }));
    await waitFor(() =>
      expect(screen.getByTestId("location").textContent).toBe(
        "/leaves?status=PENDING&page=2",
      ),
    );
  });
  it("clears leave filters while preserving unrelated query parameters", async () => {
    const user = userEvent.setup();
    show(
      "/leaves?status=PENDING&workforceUserId=7&from=2026-12-15&to=2026-12-16&page=2&source=dashboard",
    );
    await screen.findByRole("link", { name: "Ada Test" });
    await user.click(
      screen.getByRole("button", { name: "Filtreleri temizle" }),
    );
    await waitFor(() =>
      expect(mock.list.mock.lastCall?.[0]).toEqual({
        page: 1,
        status: undefined,
        workforceUserId: undefined,
        from: undefined,
        to: undefined,
      }),
    );
    expect(screen.getByTestId("location").textContent).toBe(
      "/leaves?source=dashboard",
    );
  });
  it("formats detail dates and empty fields; viewers cannot mutate", async () => {
    mock.role = "VIEWER";
    mock.find.mockResolvedValue({ ...row, status: "APPROVED" });
    show("/leaves/7");
    expect(await screen.findByText("15.12.2026 – 16.12.2026")).toBeTruthy();
    expect(screen.getByText("Onaylandı")).toBeTruthy();
    expect(screen.getAllByText("—")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Onayla" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reddet" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "İzinlere dön" }).getAttribute("href"),
    ).toBe("/leaves");
  });
  it("requires rejection note and sends the original decision payload", async () => {
    const user = userEvent.setup();
    show("/leaves/7");
    await user.click(await screen.findByRole("button", { name: "Reddet" }));
    const modal = await screen.findByRole("dialog");
    expect(
      (
        within(modal).getByRole("button", {
          name: "Reddet",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await user.type(
      within(modal).getByRole("textbox", { name: "Ret notu" }),
      "Vardiya çakışması",
    );
    await user.click(within(modal).getByRole("button", { name: "Reddet" }));
    await waitFor(() =>
      expect(mock.decide).toHaveBeenCalledWith(
        7,
        "reject",
        "Vardiya çakışması",
      ),
    );
  });
  it("planner sees create/cancel but no approve/reject", async () => {
    mock.role = "PLANNER";
    show();
    await screen.findByRole("link", { name: "Ada Test" });
    expect(
      screen.getByRole("button", { name: "Yeni izin talebi" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "İptal et" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Onayla" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reddet" })).toBeNull();
  });
  it("submits ISO dates from formatted inputs and retains values after409", async () => {
    const user = userEvent.setup();
    mock.create.mockRejectedValue(
      Object.assign(new AxiosError("409"), {
        response: {
          status: 409,
          data: {
            message:
              "Personelin bu tarihlerde bekleyen veya onaylı izin talebi var",
          },
        },
      }),
    );
    show();
    await user.click(screen.getByRole("button", { name: "Yeni izin talebi" }));
    const modal = await screen.findByRole("dialog");
    await user.click(within(modal).getByRole("combobox", { name: "Personel" }));
    await user.click(
      await screen.findByText("Ada Test", {
        selector: ".ant-select-item-option-content",
      }),
    );
    await user.click(
      within(modal).getByRole("combobox", { name: "İzin türü" }),
    );
    await user.click(
      await screen.findByText("Hastalık", {
        selector: ".ant-select-item-option-content",
      }),
    );
    await user.type(
      within(modal).getByPlaceholderText("Başlangıç tarihi"),
      "15.12.2099",
    );
    await user.keyboard("{Enter}");
    await user.type(
      within(modal).getByPlaceholderText("Bitiş tarihi"),
      "16.12.2099",
    );
    await user.keyboard("{Enter}");
    await user.type(
      within(modal).getByPlaceholderText(
        "İzin talebine ilişkin açıklama yazın.",
      ),
      "Kontrol",
    );
    await user.click(within(modal).getByRole("button", { name: "Oluştur" }));
    await waitFor(() =>
      expect(mock.create.mock.lastCall?.[0]).toEqual({
        workforceUserId: 7,
        type: "SICK",
        startDate: "2099-12-15",
        endDate: "2099-12-16",
        reason: "Kontrol",
      }),
    );
    expect(
      await screen.findByText(
        "Personelin bu tarihlerde bekleyen veya onaylı izin talebi var",
      ),
    ).toBeTruthy();
    expect(
      (
        within(modal).getByPlaceholderText(
          "İzin talebine ilişkin açıklama yazın.",
        ) as HTMLTextAreaElement
      ).value,
    ).toBe("Kontrol");
  });
  it("embedded person requests keep their fixed person filter", async () => {
    const user = userEvent.setup();
    show("/workforce-users/7?workforceUserId=999");
    await waitFor(() =>
      expect(mock.list.mock.lastCall?.[0].workforceUserId).toBe(7),
    );
    await user.click(screen.getByRole("button", { name: "Yeni izin talebi" }));
    const modal = await screen.findByRole("dialog");
    expect(
      (
        within(modal).getByRole("combobox", {
          name: "Personel",
        }) as HTMLInputElement
      ).disabled,
    ).toBe(true);
  });
  it("decision control does not activate row navigation", async () => {
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: "Onayla" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByTestId("location").textContent).toBe("/leaves");
  });
  it("pagination keeps the current filters", async () => {
    const user = userEvent.setup();
    show("/leaves?status=PENDING");
    await screen.findByRole("link", { name: "Ada Test" });
    await user.click(screen.getByTitle("2"));
    await waitFor(() =>
      expect(mock.list.mock.lastCall?.[0]).toMatchObject({
        page: 2,
        status: "PENDING",
      }),
    );
    expect(screen.getByTestId("location").textContent).toBe(
      "/leaves?status=PENDING&page=2",
    );
  });
});
