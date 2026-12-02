import {
  defaultCatalog,
  validCatalog,
  catalogStorageKey,
} from "./catalog-model";
import type { CatalogAction, CatalogSnapshot } from "./catalog-model";
export {
  defaultCatalog,
  validCatalog,
  catalogStorageKey,
  applyCatalogAction,
  descendants,
} from "./catalog-model";
export type {
  CatalogAction,
  CatalogSnapshot,
  CatalogNode,
} from "./catalog-model";
export function createCatalogStore(
  storage?: Pick<Storage, "getItem" | "setItem">,
) {
  let current = defaultCatalog(),
    storageError = false;
  try {
    const raw = storage?.getItem(catalogStorageKey);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (validCatalog(parsed)) current = parsed;
      else storageError = true;
    } else storage?.setItem(catalogStorageKey, JSON.stringify(current));
  } catch {
    storageError = true;
  }
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hasStorageError: () => storageError,
    replace(next: CatalogSnapshot, persist = true) {
      if (!validCatalog(next)) throw new Error("Katalog verisi geçersiz");
      if (persist) {
        try {
          storage?.setItem(catalogStorageKey, JSON.stringify(next));
          storageError = false;
        } catch {
          storageError = true;
          throw new Error(
            "Katalog kaydedilemedi. Tarayıcı depolamasını kontrol edin.",
          );
        }
      }
      current = next;
      listeners.forEach((listener) => listener());
    },
  };
}
let singleton: ReturnType<typeof createCatalogStore> | undefined;
export function getCatalogStore() {
  if (!singleton) {
    try {
      singleton = createCatalogStore(window.localStorage);
    } catch {
      singleton = createCatalogStore({
        getItem: () => {
          throw new Error("storage unavailable");
        },
        setItem: () => {
          throw new Error("storage unavailable");
        },
      });
    }
  }
  return singleton;
}
// The gateway is installed by the application when server-managed catalogs are enabled.
export type CatalogGateway = (
  action: CatalogAction,
  revision: number,
) => Promise<CatalogSnapshot>;
let gateway: CatalogGateway | undefined;
export function installCatalogGateway(next: CatalogGateway) {
  gateway = next;
}
export async function mutateCatalog(action: CatalogAction, role: string) {
  if (role !== "ADMIN")
    throw new Error("Bu işlem için Yönetici yetkisi gerekir");
  const store = getCatalogStore(),
    current = store.getSnapshot();
  if (!gateway) throw new Error("Sunucu bağlantısı hazır değil");
  const next = await gateway(action, current.revision);
  try {
    store.replace(next);
  } catch {
    store.replace(next, false);
  }
  return next;
}
if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key === catalogStorageKey && event.newValue) {
      try {
        const next: unknown = JSON.parse(event.newValue);
        if (validCatalog(next)) getCatalogStore().replace(next, false);
      } catch {
        /* Invalid external changes are ignored. */
      }
    }
  });
