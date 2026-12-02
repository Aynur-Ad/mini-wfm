import { useSyncExternalStore } from "react";
import { getCatalogStore } from "./failure-catalog-store";
export function useFailureCatalog() {
  const store = getCatalogStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
