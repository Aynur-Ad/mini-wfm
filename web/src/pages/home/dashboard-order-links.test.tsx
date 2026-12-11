import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { WorkOrdersPage } from "../work-orders-page";
const orders = vi.hoisted(() =>
  vi.fn(() => ({
    data: [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  })),
);
vi.mock("../../auth/use-session", () => ({
  useSession: () => ({ account: { data: { role: "VIEWER" } } }),
}));
vi.mock("../../hooks/use-workspace-records", () => ({
  useWorkspaceOrders: orders,
  useWorkspaceTeams: () => ({
    data: [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
function Url() {
  return <p data-testid="url">{useLocation().search}</p>;
}
it("kart URLsi API filtrelerine iletilir ve temizlenebilir", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter
        initialEntries={[
          "/work-orders?status=COMPLETED&completedOn=2026-12-15",
        ]}
      >
        <WorkOrdersPage />
        <Url />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  expect(orders).toHaveBeenCalledWith({
    status: ["COMPLETED"],
    completedOn: "2026-12-15",
  });
  expect(screen.getByText("Ana sayfa filtresi uygulandı")).toBeTruthy();
  fireEvent.click(
    screen.getAllByRole("button", { name: "Filtreleri temizle" })[0],
  );
  await waitFor(() => expect(screen.getByTestId("url").textContent).toBe(""));
  expect(orders).toHaveBeenLastCalledWith({});
  view.unmount();
  client.clear();
});
