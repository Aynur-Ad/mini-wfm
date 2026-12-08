import type { ChainContext } from "./catalog-types";
import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { loadCodePage, lookupCodes } from "../services/failureCodeService";
import type { FaultCodeField } from "../work-orders/fault-codes";
export function useCodeOptions(
  field: FaultCodeField,
  parentId?: string | null,
  search = "",
  enabled = true,
  includeInactive = false,
  context: ChainContext = {},
  definitionsOnly = false,
  flexible = false,
) {
  const [term, setTerm] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 200);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useInfiniteQuery({
    queryKey: [
      "failure-codes",
      "pages",
      field,
      parentId ?? null,
      term,
      includeInactive,
      context.reasonCode,
      context.causeCode,
      context.rootCauseCode,
      definitionsOnly,
      context.resolutionCode,
      flexible,
    ],
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) =>
      loadCodePage(field, parentId ?? undefined, {
        ...context,
        flexible,
        definitionsOnly,
        search: term,
        page: pageParam,
        limit: 40,
        includeInactive,
        signal,
      }),
    getNextPageParam: (last) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    enabled:
      enabled &&
      (flexible || definitionsOnly || field === "reasonCode" || !!parentId),
    staleTime: 60000,
    gcTime: 300000,
  });
  return {
    ...query,
    rows: query.data?.pages.flatMap((page) => page.data) ?? [],
    total: query.data?.pages[0]?.total ?? 0,
  };
}
export function useCodeLookup(ids: string[]) {
  const key = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["failure-codes", "lookup", key],
    queryFn: ({ signal }) => lookupCodes(key, signal),
    enabled: key.length > 0,
    staleTime: 60000,
  });
}
