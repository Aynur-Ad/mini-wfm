import { describe, expect, it } from "vitest";
import {
  applyCatalogAction,
  createCatalogStore,
  defaultCatalog,
  validCatalog,
  catalogStorageKey,
} from "./failure-catalog-store";
const add = {
  kind: "add" as const,
  field: "causeCode" as const,
  parentId: "ARZ-01",
  code: "SBP-99",
  description: "Özel sebep",
};
describe("Kalıcı hiyerarşik katalog", () => {
  it("ilk açılışta başlangıç verisini yazar ve F5 sonrası değişikliği okur", () => {
    const map = new Map<string, string>(),
      storage = {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => {
          map.set(key, value);
        },
      };
    const store = createCatalogStore(storage);
    expect(JSON.parse(map.get(catalogStorageKey)!).nodes).toHaveLength(232);
    store.replace(applyCatalogAction(store.getSnapshot(), add));
    expect(
      createCatalogStore(storage)
        .getSnapshot()
        .nodes.find((node) => node.id === "SBP-99"),
    ).toMatchObject({ parentId: "ARZ-01", active: true });
  });
  it("yanlış parent, yinelenen kod ve biçim hatasını reddeder", () => {
    expect(() =>
      applyCatalogAction(defaultCatalog(), { ...add, parentId: "KNK-01" }),
    ).toThrow();
    expect(() =>
      applyCatalogAction(defaultCatalog(), { ...add, code: "SBP-01" }),
    ).toThrow();
    expect(() =>
      applyCatalogAction(defaultCatalog(), { ...add, code: "ARZ-99" }),
    ).toThrow();
  });
  it("üst numara değişiminde çocuk bağlantılarını günceller; silme alt ağacı arşivler", () => {
    const renamed = applyCatalogAction(defaultCatalog(), {
      kind: "edit",
      id: "ARZ-01",
      code: "ARZ-99",
      description: "Yeni neden",
    });
    expect(
      renamed.nodes.filter((node) => node.parentId === "ARZ-99"),
    ).toHaveLength(4);
    const deleted = applyCatalogAction(renamed, {
      kind: "delete",
      id: "ARZ-99",
    });
    expect(deleted.nodes.find((node) => node.id === "KNK-02")?.active).toBe(
      false,
    );
    expect(deleted.nodes.find((node) => node.id === "CZM-02")).toBeDefined();
    expect(deleted.nodes.find((node) => node.id === "ARZ-02")?.active).toBe(
      true,
    );
  });
  it("sıfırlama özel kodları arşivler, varsayılanları geri getirir", () => {
    const snapshot = applyCatalogAction(
      applyCatalogAction(defaultCatalog(), add),
      { kind: "reset" },
    );
    expect(snapshot.nodes.filter((node) => node.active)).toHaveLength(232);
    expect(snapshot.nodes.find((node) => node.id === "SBP-99")?.active).toBe(
      false,
    );
  });
  it("geçersiz localStorage verisini uygulamaz; yazma hatasında bellek durumunu değiştirmez", () => {
    const storage = {
        getItem: () => "{broken",
        setItem: () => {
          throw new Error("quota");
        },
      },
      store = createCatalogStore(storage);
    expect(store.hasStorageError()).toBe(true);
    expect(store.getSnapshot().nodes).toHaveLength(232);
    expect(() =>
      store.replace(applyCatalogAction(store.getSnapshot(), add)),
    ).toThrow();
    expect(store.getSnapshot().revision).toBe(1);
    expect(
      validCatalog({ schemaVersion: 1, revision: 1, nodes: [{ id: "bad" }] }),
    ).toBe(false);
  });
});
