import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider } from "antd";
import {
  MaterialDetail,
  InventoryList,
  WarehouseDetail,
  MovementsPage,
} from "./pages";
import { http } from "../api/http";
vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { id: 1, role: "ADMIN" } } }),
}));
vi.mock("../api/http", () => ({
  http: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: () => "İşlem tamamlanamadı.",
}));
const warehouse = {
  id: 1,
  code: "MERKEZ",
  name: "Merkez Depo",
  type: "CENTRAL",
  active: true,
  teamId: null,
  location: { lat: 39.93, lng: 32.85 },
  links: [],
};
const materials = [
  {
    id: 1,
    code: "KABLO",
    name: "Kablo",
    active: true,
    isKit: false,
    unit: "METER",
  },
  {
    id: 2,
    code: "SIFIR",
    name: "Sıfır stok",
    active: true,
    isKit: false,
    unit: "PIECE",
  },
  {
    id: 3,
    code: "PASIF",
    name: "Pasif malzeme",
    active: false,
    isKit: false,
    unit: "PIECE",
  },
];
const stocks = materials.map((m) => ({
  materialId: m.id,
  code: m.code,
  name: m.name,
  unit: m.unit,
  quantity: m.id === 2 ? 0 : 5,
  version: 1,
}));
let client: QueryClient;
beforeEach(() => {
  vi.mocked(http.get).mockReset();
  vi.mocked(http.post).mockReset().mockResolvedValue({ data: {} });
  vi.mocked(http.get).mockImplementation(async (path, config) => {
    const url = String(path),
      params = (config?.params ?? {}) as { page?: number; limit?: number };
    if (url === "/warehouses/1") return { data: warehouse };
    const rows =
      url.includes("/stock") && !url.includes("movements")
        ? stocks
        : url === "/materials"
          ? materials
          : url === "/warehouses"
            ? [warehouse]
            : [];
    return {
      data: {
        data: rows,
        total: rows.length,
        page: params.page ?? 1,
        limit: params.limit ?? 10,
      },
    };
  });
});
afterEach(() => {
  cleanup();
  client?.clear();
});
function setup(path: string) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path="/inventory/warehouses"
              element={<InventoryList kind="warehouses" />}
            />
            <Route
              path="/inventory/warehouses/:id"
              element={<WarehouseDetail />}
            />
            <Route
              path="/inventory/materials/:id"
              element={<MaterialDetail />}
            />
            <Route path="/inventory/movements" element={<MovementsPage />} />
          </Routes>
        </MemoryRouter>
      </ConfigProvider>
    </QueryClientProvider>,
  );
}
it("restores inactive filtering and page; clear resets both", async () => {
  setup("/inventory/warehouses?active=false&search=depo&page=3");
  await screen.findByText("Merkez Depo");
  expect(http.get).toHaveBeenCalledWith(
    "/warehouses",
    expect.objectContaining({
      params: { page: 3, search: "depo", active: false },
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: /Filtreleri temizle/ }));
  await waitFor(() =>
    expect(http.get).toHaveBeenLastCalledWith(
      "/warehouses",
      expect.objectContaining({
        params: { page: 1, search: "", active: undefined },
      }),
    ),
  );
});
it("stock out excludes unusable materials and refreshes after saving", async () => {
  setup("/inventory/warehouses/1");
  const action = await screen.findByRole("button", { name: "Stok çıkışı" });
  await waitFor(() =>
    expect((action as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(action);
  const dialog = await screen.findByRole("dialog");
  fireEvent.mouseDown(
    within(dialog).getByRole("combobox", { name: "Malzeme" }),
  );
  const option = await waitFor(() => {
    const item = document.querySelector(
      ".ant-select-dropdown .ant-select-item-option-content",
    );
    if (!item) throw new Error("Malzeme seçenekleri yükleniyor");
    return item;
  });
  expect(option.textContent).toBe("KABLO · Kablo");
  expect(
    Array.from(
      document.querySelectorAll(
        ".ant-select-dropdown .ant-select-item-option-content",
      ),
    ).map((e) => e.textContent),
  ).toEqual(["KABLO · Kablo"]);
  fireEvent.click(option);
  await userEvent.type(
    within(dialog).getByRole("spinbutton", { name: "Miktar" }),
    "3.5",
  );
  expect(within(dialog).getByText("1,5 metre")).toBeTruthy();
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Not" }), {
    target: { value: "Saha teslimi" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Kaydet" }));
  await waitFor(() =>
    expect(http.post).toHaveBeenCalledWith(
      "/stock/out",
      expect.objectContaining({
        warehouseId: 1,
        materialId: 1,
        quantity: 3.5,
        note: "Saha teslimi",
      }),
    ),
  );
  await waitFor(() =>
    expect(
      vi
        .mocked(http.get)
        .mock.calls.filter(([p]) => p === "/warehouses/1/stock").length,
    ).toBeGreaterThan(1),
  );
});
it("inactive warehouses cannot create stock movements", async () => {
  vi.mocked(http.get).mockImplementation(async (p) =>
    String(p) === "/warehouses/1"
      ? { data: { ...warehouse, active: false } }
      : { data: { data: [], total: 0 } },
  );
  setup("/inventory/warehouses/1");
  await screen.findByText(
    "Bu depo pasif. Stok hareketi oluşturmak için önce depoyu aktifleştirin.",
  );
  expect(
    (screen.getByRole("button", { name: "Stok girişi" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("movement dates display Turkish while preserving ISO API filters", async () => {
  setup(
    "/inventory/movements?warehouseId=1&type=IN&from=2026-12-01&to=2026-12-16&page=2",
  );
  await waitFor(() =>
    expect(http.get).toHaveBeenCalledWith(
      "/stock/movements",
      expect.objectContaining({
        params: {
          warehouseId: "1",
          type: "IN",
          from: "2026-12-01",
          to: "2026-12-16",
          page: 2,
        },
      }),
    ),
  );
  expect(
    (screen.getByRole("textbox", { name: "Başlangıç" }) as HTMLInputElement)
      .value,
  ).toBe("01.12.2026");
});

it("tek işlem menüsü seçilen depoyu düzenler", async () => {
  setup("/inventory/warehouses");
  const user = userEvent.setup();
  const radio = await screen.findByRole("radio", {
    name: "MERKEZ kaydını seç",
  });
  expect(screen.queryByRole("button", { name: "Düzenle" })).toBeNull();
  await user.click(radio);
  await user.click(screen.getByRole("button", { name: "İşlem sütun menüsü" }));
  await user.click(await screen.findByRole("button", { name: "Düzenle" }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByDisplayValue("MERKEZ")).toBeTruthy();
});
it("ad sütunundaki arama sayfayı sıfırlar ve diğer filtreyi korur", async () => {
  setup("/inventory/warehouses?page=3&active=true");
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole("button", { name: "Ad sütun menüsü" }),
  );
  await user.type(
    await screen.findByRole("textbox", { name: "Ad · Ara" }),
    "Merkez",
  );
  await waitFor(
    () =>
      expect(http.get).toHaveBeenLastCalledWith(
        "/warehouses",
        expect.objectContaining({
          params: {
            page: 1,
            active: true,
            search: "",
            table: JSON.stringify({ filters: { name: { text: "Merkez" } } }),
          },
        }),
      ),
    { timeout: 3500 },
  );
});

it("boş alana veya Seçimi temizle düğmesine tıklamak filtreleri değiştirmez", async () => {
  setup("/inventory/warehouses?search=depo");
  const user = userEvent.setup();
  const radio = (await screen.findByRole("radio", {
    name: "MERKEZ kaydını seç",
  })) as HTMLInputElement;
  await user.click(radio);
  expect(radio.checked).toBe(true);
  await user.click(document.body);
  expect(radio.checked).toBe(false);
  await user.click(radio);
  await user.click(screen.getByRole("button", { name: "Seçimi temizle" }));
  expect(radio.checked).toBe(false);
  expect(screen.getByDisplayValue("depo")).toBeTruthy();
});

it("kit ağacını tek detay isteğiyle gösterir ve miktarları çarpar", async () => {
  const tree = [
    {
      id: 7,
      code: "SET",
      unit: "PIECE",
      components: [{ componentId: 8, quantity: 2 }],
    },
    {
      id: 8,
      code: "ALT",
      unit: "PIECE",
      components: [{ componentId: 1, quantity: 1.5 }],
    },
    { ...materials[0], components: [] },
  ];
  vi.mocked(http.get).mockImplementation(async (url) => {
    if (url === "/materials/7")
      return {
        data: {
          ...tree[0],
          name: "Test seti",
          isKit: true,
          active: true,
          substitutes: [],
          tree,
        },
      };
    if (url.endsWith("/bom")) return { data: { leaves: [] } };
    if (url.endsWith("/impact"))
      return { data: { kits: [], workOrders: [], totalQuantity: 0 } };
    return { data: { data: [], total: 0 } };
  });
  setup("/inventory/materials/7");
  expect(await screen.findByText("KABLO · 3 metre")).toBeTruthy();
  expect(screen.getByRole("tab", { name: "İçerik" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: "Muadiller" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: "Etki" })).toBeTruthy();
  expect(
    vi
      .mocked(http.get)
      .mock.calls.map(([url]) => url)
      .filter((url) => /^\/materials\/\d+$/.test(url)),
  ).toEqual(["/materials/7"]);
});
