import { afterEach, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { setLanguage } from "../i18n/language";
import { stockQuantity } from "./stock-balance";
import { StockPreview } from "./stock-preview";
afterEach(() => {
  cleanup();
  setLanguage("tr");
});
it("distinguishes unloaded balances and unselected materials from zero", () => {
  expect(stockQuantity(undefined, 1)).toBeUndefined();
  expect(stockQuantity([], undefined)).toBeUndefined();
  expect(stockQuantity([], 1)).toBe(0);
  render(<StockPreview operation="in" quantity={3} unit="PIECE" />);
  expect(screen.queryByRole("status")).toBeNull();
});
it("updates both transfer balances and formats them again on language change", () => {
  render(
    <StockPreview
      current={12.7}
      target={1234.1}
      operation="transfer"
      quantity={2.2}
      unit="METER"
    />,
  );
  const text = () => screen.getByRole("status").textContent;
  expect(text()).toContain("İşlem sonrası stok 10,5 metre");
  expect(text()).toContain("İşlem sonrası stok 1.236,3 metre");
  act(() => setLanguage("en"));
  expect(text()).toContain("Stock after movement 10.5 m");
  expect(text()).toContain("Stock after movement 1,236.3 m");
});
it("previews receipts and hides impossible issues", () => {
  const { rerender } = render(
    <StockPreview current={0} operation="in" quantity={4} unit="PIECE" />,
  );
  expect(screen.getByRole("status").textContent).toContain(
    "İşlem sonrası stok 4 adet",
  );
  rerender(
    <StockPreview current={2} operation="out" quantity={3} unit="PIECE" />,
  );
  expect(screen.getByRole("status").textContent).not.toContain("İşlem sonrası");
});
