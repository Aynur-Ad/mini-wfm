import { http } from "./http";
export interface LiveStaff {
  id: number;
  firstName: string;
  lastName: string;
  teamId: number | null;
  teamName: string | null;
  location: { lat: number; lng: number };
  recordedAt: string;
}
export interface NearbyStaff extends LiveStaff {
  distanceM: number;
}
export const liveStaffKey = (teamId?: number) =>
  ["live-staff", teamId ?? null] as const;
export async function getLiveStaff(
  teamId?: number,
  signal?: AbortSignal,
): Promise<LiveStaff[]> {
  return (
    await http.get<LiveStaff[]>("/live/locations", {
      params: teamId === undefined ? {} : { teamId },
      signal,
    })
  ).data;
}
export async function getNearbyStaff(
  orderId: number,
  signal?: AbortSignal,
): Promise<NearbyStaff[]> {
  return (
    await http.get<NearbyStaff[]>(`/work-orders/${orderId}/nearby-staff`, {
      params: { radius: 5000 },
      signal,
    })
  ).data;
}
