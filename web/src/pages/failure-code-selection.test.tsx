import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import { defaultCatalog } from "../catalog/catalog-model";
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
  ) => {
    const rows = enabled
      ? defaultCatalog().nodes.filter(
          (node) =>
            node.field === field &&
            (field === "reasonCode" || node.parentId === parent) &&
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
  it("seçili karta ikinci tıklama seçimi ve sağdaki tüm alt seçimleri kaldırır", async () => {
    const user = renderPage();
    await user.click(code(0, "ARZ-01"));
    await user.click(code(1, "SBP-01"));
    await user.click(code(2, "KNK-01"));
    await user.click(code(1, "SBP-01"));
    expect(code(0, "ARZ-01").getAttribute("aria-pressed")).toBe("true");
    expect(code(1, "SBP-01").getAttribute("aria-pressed")).toBe("false");
    expect(
      within(column(2)).getByText("Soldaki sütundan bir kayıt seçiniz"),
    ).toBeTruthy();
    expect(
      within(column(3)).getByText("Soldaki sütundan bir kayıt seçiniz"),
    ).toBeTruthy();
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
    expect(
      within(column(1)).getByText("Soldaki sütundan bir kayıt seçiniz"),
    ).toBeTruthy();
    expect(mutateCatalog).not.toHaveBeenCalled();
  });
});
