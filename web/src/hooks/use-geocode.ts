import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { geocodeAddress } from "../api/geocode";

export const GEOCODE_DEBOUNCE_MS = 400;
export function useGeocode(input: string, enabled = true) {
  const query = input.trim().replace(/\s+/gu, " ").toLocaleLowerCase("tr-TR");
  const valid =
    Array.from(query).length >= 3 && Array.from(query).length <= 200;
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSettled(query),
      GEOCODE_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query]);
  const ready = enabled && valid && query === settled;
  const result = useQuery({
    queryKey: ["geo", "autocomplete", settled],
    queryFn: ({ signal }) => geocodeAddress(settled, signal),
    enabled: ready,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  return {
    ...result,
    isFetching: ready && result.isFetching,
    data: ready ? result.data : undefined,
    isDebouncing: enabled && valid && query !== settled,
    isError: ready && result.isError,
  };
}
