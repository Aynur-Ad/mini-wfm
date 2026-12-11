import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import { defaultCatalog as legacyCatalog } from "../catalog/catalog-model";
const defaultCatalog = () => ({
  ...legacyCatalog(),
  nodes: legacyCatalog().nodes.map((n, i) => ({ ...n, id: i + 1 })),
});
vi.mock("../auth/use-session", () => ({
  useSession: () => ({ account: { data: { role: "ADMIN" } } }),
}));
vi.mock("../catalog/use-failure-catalog", () => ({
  useFailureCatalog: () => ({ ...defaultCatalog(), storageError: false }),
}));
vi.mock("../catalog/use-code-options", () => ({
  useCodeOptions: (
    field: string,
    parent: string,
    search: string,
    enabled: boolean,
    _includeInactive: boolean,
    context: Record<string, string> = {},
    definitionsOnly: boolean,
    flexible: boolean,
  ) => {
    const seed = legacyCatalog().nodes;
    const chains = seed
      .filter((n) => n.field === "resolutionCode")
      .map((leaf) => {
        const chain: Record<string, string> = {};
        let node = leaf;
        while (node) {
          chain[node.field] = node.code;
          node = seed.find((n) => n.id === node.parentId)!;
        }
        return chain;
      });
    const allowed = new Set(
      chains
        .filter((chain) =>
          Object.entries(context).every(
            ([key, value]) => key === field || chain[key] === value,
          ),
        )
        .map((chain) => chain[field]),
    );
    const rows = enabled
      ? defaultCatalog().nodes.filter(
          (node) =>
            node.field === field &&
            (definitionsOnly ||
              (flexible
                ? allowed.has(node.code)
                : field === "reasonCode" || node.parentId === parent)) &&
            `${node.code} ${node.description}`.includes(search),
        )
      : [];
    return {
      rows,
      total: rows.length,
      isPending: false,
      isFetching: false,
      isError: false,
      hasNextPage: false,
    };
  },
}));
vi.mock("../services/failureCodeService", () => ({
  mutateCatalog: vi.fn(),
  exportCatalog: vi.fn(),
}));
import { mutateCatalog } from "../services/failureCodeService";
import { FailureCodeAdminPage } from "./failure-code-admin-page";
const names = [
  "Neden Kodları",
  "Sebep Kodları",
  "Kök Neden Kodları",
  "Çözüm Kodları",
];
function column(i: number) {
  return screen.getByRole("region", { name: new RegExp("^" + names[i]) });
}
function code(i: number, text: string) {
  return within(column(i))
    .getByText(text, { selector: ".catalog-node-code" })
    .closest("button")!;
}
function renderPage() {
  render(
    <MemoryRouter>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <FailureCodeAdminPage />
      </ConfigProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});
describe("Katalog seçimini geri alma", () => {
  it("mevcut kodu sayısal kimliğiyle seçili zincire bağlar", async () => {
    vi.mocked(mutateCatalog).mockResolvedValue({
      revision: 2,
      affectedFields: [
        "reasonCode",
        "causeCode",
        "rootCauseCode",
        "resolutionCode",
      ],
    });
    const user = renderPage();
    await user.click(code(0, "ARZ-02"));
    await user.click(
      within(column(1)).getByRole("button", {
        name: "Sebep Kodları Mevcut kodu zincire bağla",
      }),
    );
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(await screen.findByText(/^SBP-01 -/));
    await user.click(within(dialog).getByRole("button", { name: "Bağla" }));
    expect(mutateCatalog).toHaveBeenCalledWith(
      {
        kind: "link",
        field: "causeCode",
        id: defaultCatalog().nodes.find((n) => n.code === "SBP-01")!.id,
        context: { reasonCode: "ARZ-02" },
      },
      undefined,
    );
  });
  it("yalnız seçilen zincir bağlantısını kaldırır", async () => {
    vi.mocked(mutateCatalog).mockResolvedValue({
      revision: 2,
      affectedFields: ["causeCode", "rootCauseCode", "resolutionCode"],
    });
    const user = renderPage();
    await user.click(code(0, "ARZ-01"));
    await user.click(
      within(column(1)).getByRole("button", { name: "SBP-01 Zincirden ayır" }),
    );
    await user.click(await screen.findByRole("button", { name: "Kaldır" }));
    expect(mutateCatalog).toHaveBeenCalledWith(
      {
        kind: "unlink",
        field: "causeCode",
        id: defaultCatalog().nodes.find((n) => n.code === "SBP-01")!.id,
        context: { reasonCode: "ARZ-01" },
      },
      undefined,
    );
  });

  it("seçili karta ikinci tıklama yalnız o seçimi kaldırır ve diğer seçimleri korur", async () => {
    const user = renderPage();
    await user.click(code(0, "ARZ-01"));
    await user.click(code(1, "SBP-01"));
    await user.click(code(2, "KNK-01"));
    await user.click(code(1, "SBP-01"));
    expect(code(0, "ARZ-01").getAttribute("aria-pressed")).toBe("true");
    expect(code(1, "SBP-01").getAttribute("aria-pressed")).toBe("false");
    expect(code(2, "KNK-01").getAttribute("aria-pressed")).toBe("true");
    expect(code(3, "CZM-01")).toBeTruthy();
    expect(mutateCatalog).not.toHaveBeenCalled();
  });
  it("sütun temizleme üst seçimi korur; genel temizleme aramayı da sıfırlar ve kataloğu değiştirmez", async () => {
    const user = renderPage();
    await user.click(code(0, "ARZ-01"));
    await user.click(code(1, "SBP-01"));
    await user.click(
      within(column(1)).getByRole("button", {
        name: "Sebep Kodları Seçimi temizle",
      }),
    );
    expect(code(0, "ARZ-01").getAttribute("aria-pressed")).toBe("true");
    await user.type(within(column(0)).getByRole("searchbox"), "ARZ-01");
    await user.click(screen.getByRole("button", { name: "Seçimi temizle" }));
    expect(
      (within(column(0)).getByRole("searchbox") as HTMLInputElement).value,
    ).toBe("");
    expect(code(0, "ARZ-01").getAttribute("aria-pressed")).toBe("false");
    expect(code(1, "SBP-01")).toBeTruthy();
    expect(mutateCatalog).not.toHaveBeenCalled();
  });
  it("çözümden başlayarak diğer üç sütunu daraltır, seçim kaldırılınca genişletir", async () => {
    const user = renderPage();
    expect(code(0, "ARZ-02")).toBeTruthy();
    expect(code(1, "SBP-02")).toBeTruthy();
    expect(code(2, "KNK-02")).toBeTruthy();
    await user.click(code(3, "CZM-02"));
    expect(code(0, "ARZ-01")).toBeTruthy();
    expect(code(1, "SBP-01")).toBeTruthy();
    expect(code(2, "KNK-02")).toBeTruthy();
    expect(
      within(column(0)).queryByText("ARZ-02", {
        selector: ".catalog-node-code",
      }),
    ).toBeNull();
    await user.click(code(3, "CZM-02"));
    expect(code(0, "ARZ-02")).toBeTruthy();
    expect(code(1, "SBP-02")).toBeTruthy();
    expect(mutateCatalog).not.toHaveBeenCalled();
  });
  it("sütun temizleme çözüm filtresini korur; üst kodlar eksikken zincir değişikliği yapmaz", async () => {
    const user = renderPage();
    const link = () =>
      within(column(3)).getByRole("button", {
        name: "Çözüm Kodları Mevcut kodu zincire bağla",
      });
    expect(link()).toHaveProperty("disabled", true);
    expect(
      within(column(3)).getByRole("button", { name: "CZM-02 Zincirden ayır" }),
    ).toHaveProperty("disabled", true);
    // Browsing remains available even when chain mutation requires a complete prefix.
    await user.click(code(3, "CZM-02"));
    await user.click(code(0, "ARZ-01"));
    await user.click(code(1, "SBP-01"));
    await user.click(code(2, "KNK-02"));
    expect(link()).toHaveProperty("disabled", false);
    await user.click(
      within(column(1)).getByRole("button", {
        name: "Sebep Kodları Seçimi temizle",
      }),
    );
    expect(code(0, "ARZ-01").getAttribute("aria-pressed")).toBe("true");
    expect(code(2, "KNK-02").getAttribute("aria-pressed")).toBe("true");
    expect(code(3, "CZM-02").getAttribute("aria-pressed")).toBe("true");
    expect(link()).toHaveProperty("disabled", true);
    expect(mutateCatalog).not.toHaveBeenCalled();
  });
});
