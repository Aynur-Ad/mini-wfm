import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  failureCodeService,
  getCatalogMetadata,
} from "../services/failureCodeService";
import { getCatalogStore } from "./failure-catalog-store";
import type { ReactNode } from "react";
export function CatalogSync({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const meta = useQuery({
    queryKey: ["failure-catalog-metadata"],
    queryFn: ({ signal }) => getCatalogMetadata(signal),
    staleTime: 30000,
    refetchInterval: 30000,
  });
  useEffect(() => {
    if (!meta.data) return;
    const store = getCatalogStore(),
      current = store.getSnapshot().revision;
    if (meta.data.revision > current && current > 0) {
      failureCodeService.invalidate();
      store.invalidate();
      void client.invalidateQueries({ queryKey: ["failure-codes"] });
    }
    store.setRevision(meta.data.revision);
  }, [meta.data, client]);
  useEffect(() => {
    const invalidate = (event?: Event) => {
      const affected = (
        event as CustomEvent<{ affectedFields?: string[] }> | undefined
      )?.detail?.affectedFields;
      void client.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === "failure-codes" &&
          (!affected ||
            query.queryKey[1] === "lookup" ||
            affected.includes(String(query.queryKey[2]))),
      });
      void client.invalidateQueries({ queryKey: ["failure-catalog-metadata"] });
    };
    const external = (event: StorageEvent) => {
      if (event.key !== "catalog_filter_change" || !event.newValue) return;
      try {
        const change = JSON.parse(event.newValue) as { revision?: number };
        if (
          typeof change.revision === "number" &&
          change.revision > getCatalogStore().getSnapshot().revision
        ) {
          failureCodeService.invalidate();
          getCatalogStore().invalidate();
          invalidate();
        }
      } catch {
        /* External storage values are not catalog authority. */
      }
    };
    window.addEventListener("ekipera-catalog-change", invalidate);
    window.addEventListener("storage", external);
    return () => {
      window.removeEventListener("ekipera-catalog-change", invalidate);
      window.removeEventListener("storage", external);
    };
  }, [client]);
  // Synchronization never unmounts an open form or downloads the full catalog.
  return children;
}
