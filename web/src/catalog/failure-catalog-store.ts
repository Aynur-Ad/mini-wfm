import type { CatalogNode } from "./catalog-types";
import type { FaultCodeField } from "../work-orders/fault-codes";
export type { CatalogAction, CatalogNode } from "./catalog-types";
export const collectionKeys: Record<FaultCodeField, string> = {
  reasonCode: "reason_code",
  causeCode: "cause_code",
  rootCauseCode: "root_cause_code",
  resolutionCode: "solution_code",
};
export interface NormalizedCode {
  mappingCode?: string | null;
  updatedAt?: string;
  updatedBy?: string | null;
  id: number;
  code: string;
  name: string;
  nameEn: string;
  isActive: boolean;
}
const fields = Object.keys(collectionKeys) as FaultCodeField[];
export function createCatalogStore(
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  const collections = new Map<FaultCodeField, Map<number, CatalogNode>>();
  let snapshot = {
    revision: 0,
    nodes: [] as CatalogNode[],
    storageError: false,
  };
  const listeners = new Set<() => void>();
  function notify() {
    snapshot = {
      ...snapshot,
      nodes: [...collections.values()].flatMap((map) => [...map.values()]),
    };
    listeners.forEach((fn) => fn());
  }
  function persist(field: FaultCodeField) {
    try {
      const rows: NormalizedCode[] = [
        ...(collections.get(field)?.values() ?? []),
      ].map((node) => ({
        id: node.id,
        mappingCode: node.mappingCode,
        updatedAt: node.updatedAt,
        updatedBy: node.updatedBy,
        code: node.code,
        name: node.description,
        nameEn: node.descriptionEn,
        isActive: node.active,
      }));
      storage?.setItem(collectionKeys[field], JSON.stringify(rows));
    } catch {
      snapshot = { ...snapshot, storageError: true };
    }
  }
  return {
    getSnapshot: () => snapshot,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    hasStorageError: () => snapshot.storageError,
    // Only the addressed collection is merged/persisted. No default tree is hydrated.
    merge(field: FaultCodeField, nodes: CatalogNode[]) {
      const map = collections.get(field) ?? new Map<number, CatalogNode>();
      for (const node of nodes)
        if (node.field === field) map.set(node.id, node);
      collections.set(field, map);
      persist(field);
      notify();
    },
    setRevision(revision: number) {
      if (revision > snapshot.revision) {
        snapshot = { ...snapshot, revision };
        notify();
      }
    },
    invalidate(affected: FaultCodeField[] = fields) {
      for (const field of affected) {
        collections.delete(field);
        try {
          storage?.removeItem(collectionKeys[field]);
        } catch {
          snapshot = { ...snapshot, storageError: true };
        }
      }
      notify();
    },
  };
}
let singleton: ReturnType<typeof createCatalogStore> | undefined;
export function getCatalogStore() {
  if (!singleton) {
    try {
      singleton = createCatalogStore(window.localStorage);
    } catch {
      singleton = createCatalogStore();
    }
  }
  return singleton;
}
// Persisted records are a write-through cache, never authority or an offline catalog.
// Authentication and validation always stay on the server. F5 fetches only needed pages.
