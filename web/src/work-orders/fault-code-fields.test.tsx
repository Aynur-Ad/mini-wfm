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
          params?: {
            parentId?: string;
            search?: string;
            page?: number;
            reasonCode?: string;
            causeCode?: string;
            rootCauseCode?: string;
            resolutionCode?: string;
            flexible?: boolean;
          };
        },
      ) => {
        const fields = {
          "work-order-reasons": "reasonCode",
          "work-order-causes": "causeCode",
          "work-order-root-causes": "rootCauseCode",
          "work-order-resolutions": "resolutionCode",
        };
        const field = fields[path.split("/").at(-1) as keyof typeof fields];
        const seed = defaultCatalog().nodes;
        const chains = seed
          .filter((n) => n.field === "resolutionCode")
          .map((leaf) => {
            const result: Record<string, string> = {};
            let node = leaf;
            while (node) {
              result[node.field] = node.code;
              node = seed.find((n) => n.id === node.parentId)!;
            }
            return result;
          });
        const matching = chains.filter((chain) =>
          Object.entries(config?.params ?? {}).every(
            ([key, value]) =>
              ![
                "reasonCode",
                "causeCode",
                "rootCauseCode",
                "resolutionCode",
              ].includes(key) ||
              key === field ||
              chain[key] === value,
          ),
        );
        const allowed = new Set(matching.map((chain) => chain[field]));
        const data = seed
          .map((n) =>
            mockState.inactive && n.id === "ARZ-08"
              ? { ...n, active: false }
              : n,
          )
          .filter(
            (n) =>
              n.active &&
              n.field === field &&
              (config?.params?.flexible
                ? allowed.has(n.code)
                : field === "reasonCode" ||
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
          <Form.Item shouldUpdate noStyle>
            {({ getFieldsValue }) => (
              <output data-testid="selection">
                {JSON.stringify(getFieldsValue())}
              </output>
            )}
          </Form.Item>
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
  it("çözümden başlayabilir ve kök nedeni seçili çözüme göre daraltır", async () => {
    const user = renderForm();
    for (const field of [
      "Neden Kodu",
      "Sebep Kodu",
      "Kök Neden Kodu",
      "Çözüm Kodu",
    ])
      expect(screen.getByRole("combobox", { name: field })).toHaveProperty(
        "disabled",
        false,
      );
    await user.click(screen.getByRole("combobox", { name: "Çözüm Kodu" }));
    await user.click(
      await screen.findByText("CZM-02 - Kablo eki ve izolasyon yenileme"),
    );
    await user.click(screen.getByRole("combobox", { name: "Kök Neden Kodu" }));
    expect(
      await screen.findByText("KNK-02 - Kablo izolasyon eskimesi"),
    ).toBeTruthy();
    const options = document.querySelector(
      ".ant-select-dropdown:not(.ant-select-dropdown-hidden)",
    );
    expect(options?.textContent).not.toContain("KNK-01 -");
    await user.click(screen.getByText("KNK-02 - Kablo izolasyon eskimesi"));
    expect(
      JSON.parse(screen.getByTestId("selection").textContent!),
    ).toMatchObject({ resolutionCode: "CZM-02", rootCauseCode: "KNK-02" });
    expect(
      JSON.parse(screen.getByTestId("selection").textContent!).reasonCode,
    ).toBeUndefined();
  });
  it("bir seçimi temizlerken diğer seçimleri korur", async () => {
    const user = renderForm({
      faultCodeVersion: "edas-v2",
      reasonCode: "ARZ-01",
      causeCode: "SBP-01",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-02",
    });
    const reason = screen.getByRole("combobox", { name: "Neden Kodu" });
    await user.click(
      reason.closest(".ant-select")!.querySelector(".ant-select-clear")!,
    );
    expect(
      JSON.parse(screen.getByTestId("selection").textContent!),
    ).toMatchObject({
      reasonCode: null,
      causeCode: "SBP-01",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-02",
    });
  });
  it("son filtre temizlenince diğer alanın seçeneklerini yeniden genişletir", async () => {
    const user = renderForm({
      faultCodeVersion: "edas-v2",
      resolutionCode: "CZM-02",
    });
    const root = screen.getByRole("combobox", { name: "Kök Neden Kodu" });
    await user.click(root);
    expect(
      await screen.findByText("KNK-02 - Kablo izolasyon eskimesi"),
    ).toBeTruthy();
    await user.keyboard("{Escape}");
    const resolution = screen.getByRole("combobox", { name: "Çözüm Kodu" });
    await user.click(
      resolution.closest(".ant-select")!.querySelector(".ant-select-clear")!,
    );
    await user.click(root);
    expect(
      await screen.findByText("KNK-01 - Üçüncü şahıs kazı hasarı"),
    ).toBeTruthy();
  });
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
    expect(vi.mocked(http.get)).not.toHaveBeenCalled();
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
      false,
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
