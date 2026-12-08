import { describe, expect, it, vi } from "vitest";
import { collectionKeys, createCatalogStore } from "./failure-catalog-store";
import {
  defaultCatalog as legacyCatalog,
  applyCatalogAction,
  validCatalog,
} from "./catalog-model";
const defaultCatalog = () => ({
  ...legacyCatalog(),
  nodes: legacyCatalog().nodes.map((n, i) => ({ ...n, id: i + 1 })),
});
describe("Parçalı katalog önbelleği", () => {
  it("başlangıçta bütün ağacı yüklemez veya yazmaz; yalnız ilgili koleksiyonu yazar", () => {
    const storage = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
      store = createCatalogStore(storage);
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(store.getSnapshot().nodes).toEqual([]);
    const node = defaultCatalog().nodes.find(
      (n) => n.field === "resolutionCode",
    )!;
    store.setRevision(2);
    store.merge("resolutionCode", [node]);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    const [key, json] = storage.setItem.mock.calls[0];
    expect(key).toBe("solution_code");
    expect(JSON.parse(json)[0]).toMatchObject({
      id: node.id,
      name: node.description,
      isActive: true,
    });
    expect(Object.keys(collectionKeys)).toHaveLength(4);
  });
  it("boşalan koleksiyon diğerlerini etkilemez; kota hatası sunucu verisini kaybettirmez", () => {
    const storage = {
        getItem: vi.fn(),
        setItem: vi.fn(() => {
          throw new Error("quota");
        }),
        removeItem: vi.fn(),
      },
      store = createCatalogStore(storage),
      seed = defaultCatalog().nodes;
    store.merge("reasonCode", [seed[0]]);
    store.merge("resolutionCode", [
      seed.find((n) => n.field === "resolutionCode")!,
    ]);
    expect(store.hasStorageError()).toBe(true);
    store.invalidate(["resolutionCode"]);
    expect(store.getSnapshot().nodes).toEqual([seed[0]]);
    expect(storage.removeItem).toHaveBeenCalledWith("solution_code");
  });
  it("eski varsayılan katalog aktarımı hatalı hiyerarşiyi kabul etmez", () => {
    expect(() =>
      applyCatalogAction(legacyCatalog(), {
        kind: "add",
        field: "causeCode",
        parentId: "KNK-01",
        code: "SBP-99",
        description: "Geçersiz",
      }),
    ).toThrow();
    expect(validCatalog(legacyCatalog())).toBe(true);
  });
});
