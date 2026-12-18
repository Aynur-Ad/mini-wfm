import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TeamDetailPage } from "./team-detail-page";
const state = vi.hoisted(() => ({ role: "ADMIN" }));
vi.mock("../auth/use-session", () => ({
  useSession: () => ({ canManagePeople: state.role === "ADMIN" }),
}));
vi.mock("../hooks/use-teams", () => ({
  useTeam: () => ({
    data: {
      id: 7,
      name: "Batı",
      members: [],
      description: "Saha",
      isActive: true,
      createdAt: "2026-12-09",
      updatedAt: "2026-12-09",
    },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("../components/team-members-panel", () => ({
  TeamMembersPanel: () => <p>Ekip üyeleri korunuyor</p>,
}));
vi.mock("../components/team-form-modal", () => ({ TeamFormModal: () => null }));
vi.mock("../components/zones/team-zone-panel", () => ({
  default: ({ canManage, teamId }: { canManage: boolean; teamId: number }) => (
    <p>
      {teamId} {canManage ? "Bölge yönetimi açık" : "Bölge salt okunur"}
    </p>
  ),
}));
beforeEach(() => {
  state.role = "ADMIN";
});
describe("Ekip detayındaki bölge sekmesi", () => {
  it.each(["ADMIN", "PLANNER", "VIEWER"])(
    "%s için bölge sekmesi ve doğru düzenleme yetkisi vardır",
    async (role) => {
      state.role = role;
      const view = render(
        <MemoryRouter initialEntries={["/teams/7?tab=members"]}>
          <Routes>
            <Route path="/teams/:id" element={<TeamDetailPage />} />
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.getByText("Ekip üyeleri korunuyor")).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: "Bölge" }));
      expect(
        await screen.findByText(
          role === "ADMIN" ? "7 Bölge yönetimi açık" : "7 Bölge salt okunur",
        ),
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: /Üyeler/ }));
      expect(screen.getByText("Ekip üyeleri korunuyor")).toBeTruthy();
      view.unmount();
    },
  );
});
