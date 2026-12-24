import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { applyBrand, brand } from "./brand";
import { WorkspaceBrand } from "./components/workspace-brand";
import { translator } from "./i18n/messages";

describe("Ürün adı ve simgesi", () => {
  it("başlığı ve açıklamayı tekrar çalıştırmada çoğaltmaz", () => {
    const page = document.implementation.createHTMLDocument();
    const description = page.createElement("meta");
    description.name = "description";
    const icon = page.createElement("link");
    icon.rel = "icon";
    page.head.append(description, icon);
    applyBrand(page);
    applyBrand(page);
    expect(page.title).toBe(`${brand.name} | İş Gücü ve Ekip Yönetimi`);
    expect(description.content.startsWith(brand.name + " ")).toBe(true);
    expect(icon.getAttribute("href")).toBe(import.meta.env.BASE_URL + brand.icon);
  });

  it("geniş ve dar menüde aynı adı kullanır", () => {
    const view = render(<WorkspaceBrand />);
    expect(view.getByText(brand.name)).toBeTruthy();
    view.rerender(<WorkspaceBrand compact />);
    expect(view.getByLabelText(brand.name)).toBeTruthy();
    expect(view.container.querySelector("img")?.getAttribute("src")).toBe(
      import.meta.env.BASE_URL + brand.icon,
    );
  });

  it("ana sayfa bağlantısında dil değişince ürün adını korur", () => {
    const args = { brand: brand.name };
    expect(translator("tr")("{brand} ana sayfa", args)).toBe(
      `${brand.name} ana sayfa`,
    );
    expect(translator("en")("{brand} ana sayfa", args)).toBe(
      `${brand.name} home`,
    );
  });
});
