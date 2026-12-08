import { isTurkeyPoint } from "../../utils/location";

export function readMapFocus(params: URLSearchParams) {
  const lat = params.get("focusLat");
  const lng = params.get("focusLng");
  if (!lat?.trim() || !lng?.trim()) return null;
  const point = { lat: Number(lat), lng: Number(lng) };
  return isTurkeyPoint(point) ? point : null;
}
