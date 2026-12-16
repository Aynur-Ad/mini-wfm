import { expect, it } from "vitest";
import {
  quantityError,
  validPage,
  numberText,
  maximumQuantity,
} from "./policy";
it.each([
  NaN,
  Infinity,
  -Infinity,
  0,
  -1,
  null,
  undefined,
  "2",
  maximumQuantity + 1,
])("rejects invalid stock amount %s", (v) =>
  expect(quantityError(v, "METER")).toBeTruthy(),
);
it("enforces piece precision and available stock", () => {
  expect(quantityError(1.5, "PIECE")).toContain("tam sayı");
  expect(quantityError(1.005, "KG")).toContain("ondalık");
  expect(quantityError(6, "PIECE", 5)).toContain("mevcut stok");
  expect(quantityError(5, "PIECE", 5)).toBeUndefined();
  expect(quantityError(2.35, "METER", 2.5)).toBeUndefined();
});
it.each(["-1", "0", "1.5", "Infinity", "text", "1000001", null])(
  "normalizes invalid page %s",
  (v) => expect(validPage(v)).toBe(1),
);
it("preserves valid pages and Turkish numbers", () => {
  expect(validPage("3")).toBe(3);
  expect(numberText(1234.5)).toBe("1.234,5");
  expect(numberText(null)).toBe("—");
});
