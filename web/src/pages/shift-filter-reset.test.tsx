import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
const mock = vi.hoisted(() => ({
  teams: [
    { id: 1, name: "Birinci Ekip" },
    { id: 2, name: "İkinci Ekip" },
  ],
  people: [
    {
      id: 11,
      firstName: "Ali",
      lastName: "Birinci",
      teamId: 1,
      isActive: true,
    },
    { id: 22, firstName: "Ece", lastName: "İkinci", teamId: 2, isActive: true },
  ],
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data: queryKey[0] === "teams" ? mock.teams : mock.people,
    isPending: false,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("../api/shifts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/shifts")>()),
  useShiftsRange: () => ({ data: [], isPending: false, isError: false }),
}));
vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { role: "VIEWER" } } }),
}));
vi.mock("../components/shift-week-board", () => ({
  ShiftWeekBoard: ({
    people,
    days,
  }: {
    people: { id: number; firstName: string }[];
    days: unknown[];
  }) => (
    <div
      data-testid="board"
      data-ids={people.map((p) => p.id).join(",")}
      data-days={days.length}
    >
      {people.map((p) => p.firstName).join(", ")}
    </div>
  ),
}));
import { ShiftsPage } from "./shifts-page";
function renderPage() {
  render(
    <MemoryRouter>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <ShiftsPage />
      </ConfigProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
beforeEach(() => window.localStorage.clear());
describe("Vardiya kademeli filtreleri", () => {
  it("ekip değişince önceki personel filtresi kalkar; farklı ekip boş görünmez", async () => {
    const user = renderPage();
    await user.click(screen.getByRole("combobox", { name: "Personel" }));
    await user.click(
      screen.getByText("Ali Birinci", {
        selector: ".ant-select-item-option-content",
      }),
    );
    expect(screen.getByTestId("board").getAttribute("data-ids")).toBe("11");
    await user.click(screen.getByRole("combobox", { name: "Ekip" }));
    await user.click(
      screen.getByText("İkinci Ekip", {
        selector: ".ant-select-item-option-content",
      }),
    );
    expect(screen.getByTestId("board").getAttribute("data-ids")).toBe("22");
  });
  it("genel temizleme tüm personeli ve bu haftanın görünümünü geri getirir", async () => {
    const user = renderPage();
    await user.click(screen.getByRole("combobox", { name: "Ekip" }));
    await user.click(
      screen.getByText("İkinci Ekip", {
        selector: ".ant-select-item-option-content",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Bu ay" }));
    await user.click(
      screen.getByRole("button", { name: "Filtreleri temizle" }),
    );
    expect(screen.getByTestId("board").getAttribute("data-ids")).toBe("11,22");
    expect(screen.getByTestId("board").getAttribute("data-days")).toBe("7");
  });
});
