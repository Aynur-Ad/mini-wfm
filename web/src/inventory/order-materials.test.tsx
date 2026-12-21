import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { http } from "../api/http";
import { OrderMaterials } from "./order-materials";

vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { role: "PLANNER" } } }),
}));
vi.mock("../api/http", () => ({
  http: { get: vi.fn(), put: vi.fn() },
  apiErrorMessage: () => "Plan değişti.",
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  let version = 1;
  vi.mocked(http.get).mockImplementation(async (url) => ({
    data: url.endsWith("/plan")
      ? {
          version,
          items: [
            {
              materialId: 1,
              name: "Kablo",
              code: "K1",
              unit: "METER",
              quantity: version,
            },
          ],
        }
      : { total: 0, data: [] },
  }));
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <OrderMaterials id={9} status="OPEN" teamId={null} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return async () => {
    version++;
    await client.invalidateQueries();
  };
}

it("atanmamış emirde dolu plan için bile kaynak sorgusu göndermez", async () => {
  setup();
  await screen.findByText("K1 · Kablo");
  const button = screen.getByRole("button", {
    name: /Eksik malzemeleri nereden alabilirim/,
  });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.click(button);
  expect(http.get).not.toHaveBeenCalledWith(
    expect.stringContaining("material-sources"),
    expect.anything(),
  );
});

it("arka plan yenilemesi açık formun sürümünü değiştirmez, 409 sonrası elle yüklenir", async () => {
  const refresh = setup();
  vi.mocked(http.put)
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409 } })
    .mockResolvedValueOnce({ data: [] });
  await screen.findByText("K1 · Kablo");
  fireEvent.click(screen.getByRole("button", { name: /Planı düzenle/ }));
  await screen.findByText("Kaydet");
  await refresh();
  fireEvent.click(screen.getByText("Kaydet"));
  await screen.findByText("Güncel planı yükle");
  expect(http.put).toHaveBeenCalledWith("/work-orders/9/materials", {
    items: [{ materialId: 1, quantity: 1 }],
    version: 1,
  });
  fireEvent.click(screen.getByText("Güncel planı yükle"));
  await waitFor(() =>
    expect(screen.queryByText("Güncel planı yükle")).toBeNull(),
  );
  fireEvent.click(screen.getByText("Kaydet"));
  await waitFor(() =>
    expect(http.put).toHaveBeenLastCalledWith("/work-orders/9/materials", {
      items: [{ materialId: 1, quantity: 2 }],
      version: 2,
    }),
  );
});
