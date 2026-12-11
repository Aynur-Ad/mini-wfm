import { http } from "./http";
import type { GeoPoint } from "../utils/location";

export interface GeocodeResult {
  label: string;
  location: GeoPoint;
}
export interface GeocodeResponse {
  results: GeocodeResult[];
  source: "cache" | "provider";
}

export async function geocodeAddress(query: string, signal?: AbortSignal) {
  return (
    await http.get<GeocodeResponse>("/geo/geocode", {
      params: { q: query.trim() },
      signal,
    })
  ).data;
}
