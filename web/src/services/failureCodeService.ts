import { http } from "../api/http";
import { getCatalogStore } from "../catalog/failure-catalog-store";
import type { CatalogAction, CatalogNode } from "../catalog/catalog-types";
import type { FaultCodeField } from "../work-orders/fault-codes";
export type FailureCode = CatalogNode;
export interface CodePage {
  data: CatalogNode[];
  total: number;
  page: number;
  limit: number;
  revision: number;
}
export interface PageOptions {
  resolutionCode?: string;
  flexible?: boolean;
  reasonCode?: string;
  causeCode?: string;
  rootCauseCode?: string;
  definitionsOnly?: boolean;
  search?: string;
  page?: number;
  limit?: number;
  signal?: AbortSignal;
  includeInactive?: boolean;
}
export interface FailureCodeTransport {
  list(
    field: FaultCodeField,
    parentId?: string,
    options?: PageOptions,
  ): Promise<CodePage>;
}
const paths: Record<FaultCodeField, string> = {
  reasonCode: "work-order-reasons",
  causeCode: "work-order-causes",
  rootCauseCode: "work-order-root-causes",
  resolutionCode: "work-order-resolutions",
};
export const httpFailureCodeTransport: FailureCodeTransport = {
  async list(field, parentId, { signal, ...options } = {}) {
    return (
      await http.get<CodePage>(`/${paths[field]}`, {
        params: { ...options, ...(parentId ? { parentId } : {}) },
        signal,
      })
    ).data;
  },
};
export function createFailureCodeService(
  transport: FailureCodeTransport,
  ttl = 60000,
) {
  const cache = new Map<string, { expires: number; data: CodePage }>();
  let generation = 0;
  async function list(
    field: FaultCodeField,
    parentId?: string,
    options: PageOptions = {},
  ) {
    if (options.signal?.aborted)
      throw new DOMException("Aborted", "AbortError");
    const key = JSON.stringify([
      field,
      parentId,
      options.search ?? "",
      options.page ?? 1,
      options.limit ?? 40,
      options.includeInactive ?? false,
      options.reasonCode,
      options.causeCode,
      options.rootCauseCode,
      options.definitionsOnly ?? false,
      options.resolutionCode,
      options.flexible ?? false,
    ]);
    const entry = cache.get(key);
    if (entry && entry.expires > Date.now()) return entry.data;
    const started = generation;
    const data = await transport.list(field, parentId, options);
    if (!options.signal?.aborted && started === generation) {
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(key, { expires: Date.now() + ttl, data });
    }
    return data;
  }
  return {
    list,
    invalidate(affected?: FaultCodeField[]) {
      generation++;
      for (const key of cache.keys())
        if (
          !affected ||
          affected.includes(JSON.parse(key)[0] as FaultCodeField)
        )
          cache.delete(key);
    },
    getReasons: (options?: PageOptions) =>
      list("reasonCode", undefined, options),
    getCausesByReason: (reasonId: string, options?: PageOptions) =>
      list("causeCode", reasonId, options),
    getRootCausesByCause: (causeId: string, options?: PageOptions) =>
      list("rootCauseCode", causeId, options),
    getResolutionsByRootCause: (rootCauseId: string, options?: PageOptions) =>
      list("resolutionCode", rootCauseId, options),
  };
}
export const failureCodeService = createFailureCodeService(
  httpFailureCodeTransport,
);
export const {
  getReasons,
  getCausesByReason,
  getRootCausesByCause,
  getResolutionsByRootCause,
} = failureCodeService;
export async function loadCodePage(
  field: FaultCodeField,
  parentId?: string,
  options?: PageOptions,
) {
  const page = await failureCodeService.list(field, parentId, options),
    store = getCatalogStore();
  if (page.revision < store.getSnapshot().revision)
    throw new Error("Katalog güncellendi. Tekrar deneyin.");
  if (
    store.getSnapshot().revision > 0 &&
    page.revision > store.getSnapshot().revision
  ) {
    failureCodeService.invalidate();
    store.invalidate();
    window.dispatchEvent(
      new CustomEvent("ekipera-catalog-change", {
        detail: { revision: page.revision },
      }),
    );
  }
  store.setRevision(page.revision);
  store.merge(field, page.data);
  return page;
}
export async function getCatalogMetadata(signal?: AbortSignal) {
  return (
    await http.get<{ revision: number }>("/catalog-filters/metadata", {
      signal,
    })
  ).data;
}
export async function lookupCodes(ids: string[], signal?: AbortSignal) {
  const nodes: CatalogNode[] = [];
  const unique = [...new Set(ids)].sort();
  // Reports resolve only codes present in returned rows, in bounded batches.
  for (let i = 0; i < unique.length; i += 200) {
    nodes.push(
      ...(
        await http.post<CatalogNode[]>(
          "/catalog-filters/lookup",
          { ids: unique.slice(i, i + 200) },
          { signal },
        )
      ).data,
    );
  }
  const store = getCatalogStore();
  for (const field of Object.keys(paths) as FaultCodeField[]) {
    const rows = nodes.filter((node) => node.field === field);
    if (rows.length) store.merge(field, rows);
  }
  return nodes;
}
export async function mutateCatalog(
  action: CatalogAction,
  observedRevision?: number,
) {
  const store = getCatalogStore();
  const expectedRevision =
    observedRevision ??
    (store.getSnapshot().revision || (await getCatalogMetadata()).revision);
  let result: {
    revision: number;
    node?: CatalogNode;
    affectedFields: FaultCodeField[];
  };
  try {
    result = (
      await http.post<typeof result>("/catalog-filters/actions", {
        ...action,
        expectedRevision,
      })
    ).data;
  } catch (error) {
    // Reconcile stale revision after conflict without overwriting the open editor.
    const meta = await getCatalogMetadata().catch(() => null);
    if (meta && meta.revision > store.getSnapshot().revision) {
      failureCodeService.invalidate();
      store.invalidate();
      store.setRevision(meta.revision);
      window.dispatchEvent(new CustomEvent("ekipera-catalog-change"));
    }
    throw error;
  }
  failureCodeService.invalidate(result.affectedFields);
  store.setRevision(result.revision);
  store.invalidate(result.affectedFields);
  if (result.node) store.merge(result.node.field, [result.node]);
  try {
    window.localStorage.setItem(
      "catalog_filter_change",
      JSON.stringify(result),
    );
  } catch {
    /* Cache is optional. */
  }
  window.dispatchEvent(
    new CustomEvent("ekipera-catalog-change", { detail: result }),
  );
  return result;
}
export async function exportCatalog() {
  return (await http.get("/catalog-filters/export")).data as unknown;
}
