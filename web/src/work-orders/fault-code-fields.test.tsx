import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Form, ConfigProvider } from "antd";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { http } from "../api/http";
import { failureCodeService } from "../services/failureCodeService";
import { defaultCatalog } from "../catalog/catalog-model";
const mockState = vi.hoisted(() => ({ inactive: false }));
vi.mock("../api/http", () => ({
  http: {
    get: vi.fn(
      async (
        path: string,
        config?: {
          params?: { parentId?: string; search?: string; page?: number };
        },
      ) => {
        const fields = {
          "work-order-reasons": "reasonCode",
          "work-order-causes": "causeCode",
          "work-order-root-causes": "rootCauseCode",
          "work-order-resolutions": "resolutionCode",
        };
        const field = fields[path.split("/").at(-1) as keyof typeof fields];
        const data = defaultCatalog()
          .nodes.map((n) =>
            mockState.inactive && n.id === "ARZ-08"
              ? { ...n, active: false }
              : n,
          )
          .filter(
            (n) =>
              n.active &&
              n.field === field &&
              (field === "reasonCode" ||
                n.parentId === config?.params?.parentId) &&
              (!config?.params?.search ||
                (n.code + " " + n.description)
                  .toLowerCase()
                  .includes(config.params.search.toLowerCase())),
          );
        return {
          data: { data, total: data.length, page: 1, limit: 40, revision: 1 },
        };
      },
    ),
    post: vi.fn(async (_path: string, body: { ids: string[] }) => ({
      data: defaultCatalog()
        .nodes.map((n) =>
          mockState.inactive && n.id === "ARZ-08" ? { ...n, active: false } : n,
        )
        .filter((n) => body.ids.includes(n.id)),
    })),
  },
}));
import { FaultCodeFields } from "./fault-code-fields";
import { FaultCodesCard } from "./fault-codes-card";
function renderForm(
  initialValues: Record<string, string | null> = {
    faultCodeVersion: "edas-v2",
  },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <Form initialValues={initialValues}>
          <FaultCodeFields />
        </Form>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
describe("Kod seçimi arayüzü", () => {
  beforeEach(() => {
    mockState.inactive = false;
    failureCodeService.invalidate();
  });
  it("alt alanları kilitler, yalnız çocukları açar ve üst seçim temizlenince tekrar kilitler", async () => {
    const user = renderForm();
    const reason = screen.getByRole("combobox", {
      name: "Neden Kodu",
    });
    let cause = screen.getByRole("combobox", {
      name: "Sebep Kodu",
    });
    let root = screen.getByRole("combobox", {
      name: "Kök Neden Kodu",
    });
    expect(cause).toHaveProperty("disabled", true);
    expect(root).toHaveProperty("disabled", true);
    await user.click(reason);
    await user.click(
      await screen.findByText("ARZ-01 - OG (Orta Gerilim) Şebeke Kesintisi"),
    );
    cause = screen.getByRole("combobox", { name: "Sebep Kodu" });
    await waitFor(() => expect(cause).toHaveProperty("disabled", false));
    await user.click(cause);
    await user.click(await screen.findByText("SBP-01 - Yeraltı kablo arızası"));
    root = screen.getByRole("combobox", { name: "Kök Neden Kodu" });
    await waitFor(() => expect(root).toHaveProperty("disabled", false));
    await user.click(root);
    await user.type(root, "izolasyon");
    await user.click(
      await screen.findByText("KNK-02 - Kablo izolasyon eskimesi"),
    );
    let resolution = screen.getByRole("combobox", {
      name: "Çözüm Kodu",
    });
    await waitFor(() => expect(resolution).toHaveProperty("disabled", false));
    await user.click(resolution);
    await user.click(
      await screen.findByText("CZM-02 - Kablo eki ve izolasyon yenileme"),
    );
    await user.click(reason);
    await user.click(
      await screen.findByText(
        "ARZ-02 - AG (Alçak Gerilim) Şebeke / Branşman Arızası",
      ),
    );
    cause = screen.getByRole("combobox", { name: "Sebep Kodu" });
    root = screen.getByRole("combobox", { name: "Kök Neden Kodu" });
    resolution = screen.getByRole("combobox", { name: "Çözüm Kodu" });
    await waitFor(() => expect(root).toHaveProperty("disabled", true));
    expect(resolution).toHaveProperty("disabled", true);
    await user.click(cause);
    expect(
      await screen.findByText("SBP-05 - Saha dağıtım kutusu arızası"),
    ).toBeTruthy();
    expect(screen.queryByText("SBP-01 - Yeraltı kablo arızası")).toBeNull();
  }, 15000);
  it("dolu düzenleme formunda bile alt koleksiyonlar kullanıcı açana kadar yüklenmez", async () => {
    failureCodeService.invalidate();
    vi.mocked(http.get).mockClear();
    const user = renderForm({
      faultCodeVersion: "edas-v2",
      reasonCode: "ARZ-01",
      causeCode: "SBP-01",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-02",
    });
    await waitFor(() =>
      expect(vi.mocked(http.get).mock.calls.length).toBeGreaterThan(0),
    );
    expect(
      vi
        .mocked(http.get)
        .mock.calls.every(([path]) => path === "/work-order-reasons"),
    ).toBe(true);
    await user.click(screen.getByRole("combobox", { name: "Sebep Kodu" }));
    await waitFor(() =>
      expect(
        vi
          .mocked(http.get)
          .mock.calls.some(([path]) => path === "/work-order-causes"),
      ).toBe(true),
    );
  });
  it("kayıtlı pasif kodun etiketi görünür ama seçenek listesine eklenmez", async () => {
    mockState.inactive = true;
    const user = renderForm({
      faultCodeVersion: "edas-v2",
      reasonCode: "ARZ-08",
    });
    await waitFor(() => expect(screen.getByText(/ARZ-08.*Pasif/)).toBeTruthy());
    await user.click(screen.getByRole("combobox", { name: "Neden Kodu" }));
    const labels = Array.from(
      document.querySelectorAll(
        ".ant-select-dropdown .ant-select-item-option-content",
      ),
    ).map((el) => el.textContent);
    expect(labels.some((label) => label?.includes("ARZ-08"))).toBe(false);
  });
  it("eski kayıt etiketini korur ve açık katalog geçişi sunar", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FaultCodesCard
          order={{ reasonCode: "ARZ-02", faultCodeVersion: "legacy-v1" }}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Dağıtım Trafosu / Pano Arızası")).toBeTruthy();
  });
  it("açık geçiş eski seçimleri temizler ve yeni neden seçimini açar", async () => {
    const user = renderForm({
      faultCodeVersion: "legacy-v1",
      reasonCode: "ARZ-02",
      causeCode: "SBP-04",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-05",
    });
    expect(screen.getByRole("combobox", { name: "Neden Kodu" })).toHaveProperty(
      "disabled",
      true,
    );
    await user.click(screen.getByRole("button", { name: "Yeni kataloğa geç" }));
    expect(screen.getByRole("combobox", { name: "Neden Kodu" })).toHaveProperty(
      "disabled",
      false,
    );
    expect(screen.getByRole("combobox", { name: "Sebep Kodu" })).toHaveProperty(
      "disabled",
      true,
    );
  });
  it("kayıt sürerken neden alanı da kilitlenir", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <Form initialValues={{ faultCodeVersion: "edas-v2" }}>
          <FaultCodeFields disabled />
        </Form>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("combobox", { name: "Neden Kodu" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});
