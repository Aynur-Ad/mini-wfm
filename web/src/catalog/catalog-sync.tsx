import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Spin } from "antd";
import { http } from "../api/http";
import { useTranslation } from "../i18n/language";
import { useFailureCatalog } from "./use-failure-catalog";
import {
  getCatalogStore,
  installCatalogGateway,
  validCatalog,
} from "./failure-catalog-store";
import type { CatalogSnapshot } from "./failure-catalog-store";
import type { ReactNode } from "react";
async function refreshCatalog() {
  const next: unknown = (await http.get("/failure-codes/catalog")).data;
  if (!validCatalog(next)) throw new Error("Katalog verisi geçersiz");
  return next;
}
installCatalogGateway(async (action, expectedRevision) => {
  try {
    const next: unknown = (
      await http.post("/failure-codes/catalog/actions", {
        ...action,
        expectedRevision,
      })
    ).data;
    if (!validCatalog(next)) throw new Error("Katalog verisi geçersiz");
    return next;
  } catch (error) {
    try {
      getCatalogStore().replace(await refreshCatalog());
    } catch {
      /* Keep the last known valid snapshot. */
    }
    throw error;
  }
});
export function CatalogSync({ children }: { children: ReactNode }) {
  const hydrated = useRef(false);
  const t = useTranslation(),
    snapshot = useFailureCatalog(),
    queryClient = useQueryClient();
  const query = useQuery<CatalogSnapshot>({
    queryKey: ["failure-catalog", "server"],
    queryFn: refreshCatalog,
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
    staleTime: 10000,
  });
  useEffect(() => {
    if (query.data) {
      const store = getCatalogStore(),
        current = store.getSnapshot();
      if (
        (!hydrated.current || query.data.revision >= current.revision) &&
        JSON.stringify(current) !== JSON.stringify(query.data)
      ) {
        try {
          store.replace(query.data);
        } catch {
          store.replace(query.data, false);
        }
      }
      hydrated.current = true;
    }
  }, [query.data]);
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ["failure-codes"] });
  }, [snapshot, queryClient]);
  if (query.isPending)
    return (
      <div className="operations-loading">
        <Spin size="large" />
      </div>
    );
  if (query.isError && !query.data)
    return (
      <Alert
        type="error"
        showIcon
        title={t("Kod kataloğu sunucudan yüklenemedi.")}
        action={
          <Button onClick={() => void query.refetch()}>{t("Yenile")}</Button>
        }
      />
    );
  // Do not mount order forms until the current server snapshot is installed.
  if (
    query.data &&
    snapshot.revision !== query.data.revision &&
    query.data.revision > snapshot.revision
  )
    return <Spin />;
  return (
    <>
      {query.isError && (
        <Alert
          type="warning"
          showIcon
          title={t("Kod kataloğu sunucudan yüklenemedi.")}
          action={
            <Button onClick={() => void query.refetch()}>{t("Yenile")}</Button>
          }
        />
      )}
      {children}
    </>
  );
}
