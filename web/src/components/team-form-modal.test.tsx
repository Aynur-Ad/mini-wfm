import { message, ConfigProvider } from "antd";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TeamFormModal } from "./team-form-modal";
import { staffingState } from "../hooks/use-table-fields";
import type { Team } from "../types";
const api = vi.hoisted(() => ({
  createTeam: vi.fn(),
  getWorkforceUsers: vi.fn(),
}));
vi.mock("../api/teams.api", () => api);
vi.mock("../api/workforce-users.api", () => api);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
const close = vi.fn();
function setup() {
  vi.spyOn(message, "info").mockImplementation(vi.fn());
  vi.spyOn(message, "success").mockImplementation(vi.fn());
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  api.getWorkforceUsers.mockResolvedValue({
    page: 1,
    limit: 30,
    total: 4,
    data: [1, 2, 3, 4].map((id) => ({
      id,
      firstName: "Ece" + id,
      lastName: "Kaya",
      registrationNumber: "P" + id,
      isActive: id !== 3,
      teamId: id === 4 ? 8 : null,
    })),
  });
  api.createTeam.mockResolvedValue({ id: 5 });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <TeamFormModal open team={null} onClose={close} />
      </ConfigProvider>
    </QueryClientProvider>,
  );
  const modal = within(screen.getByRole("dialog"));
  fireEvent.change(modal.getByLabelText("Ekip Adı"), {
    target: { value: "Saha" },
  });
  return modal;
}
it("üyesiz ekip oluşturulabilir", async () => {
  const modal = setup();
  fireEvent.click(modal.getByRole("button", { name: "Oluştur" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(api.createTeam).toHaveBeenCalledWith({
      name: "Saha",
      description: undefined,
    }),
  );
  expect(message.info).toHaveBeenCalledWith(
    expect.stringContaining("aktif personel"),
  );
});
it("yalnızca uygun personeli listeler ve kimlikleri tek istekte gönderir", async () => {
  const modal = setup();
  fireEvent.mouseDown(modal.getByRole("combobox"));
  fireEvent.click(await screen.findByText("Ece1 Kaya · P1"));
  expect(screen.queryByText("Ece3 Kaya · P3")).toBeNull();
  expect(screen.queryByText("Ece4 Kaya · P4")).toBeNull();
  fireEvent.click(screen.getByText("Ece2 Kaya · P2"));
  fireEvent.click(modal.getByRole("button", { name: "Oluştur" }));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  await waitFor(() =>
    expect(api.createTeam).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Saha", memberIds: [1, 2] }),
    ),
  );
  expect(api.createTeam).toHaveBeenCalledOnce();
});
it("pasif, üyesiz ve hazır ekipleri ayırır", () => {
  const team: Team = {
    id: 1,
    name: "Saha",
    description: null,
    isActive: true,
    createdAt: "",
    updatedAt: "",
  };
  expect(staffingState(team)).toBeUndefined();
  expect(staffingState({ ...team, activeMembers: 0 })).toBe("empty");
  expect(staffingState({ ...team, activeMembers: 1 })).toBe("ready");
  expect(staffingState({ ...team, activeMembers: 2, isActive: false })).toBe(
    "inactive",
  );
});
