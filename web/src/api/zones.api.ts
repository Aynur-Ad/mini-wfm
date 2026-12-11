import { http } from "./http";
import type { ZonePolygon } from "../utils/zone-geometry";
export interface TeamZone {
  id: number;
  teamId: number;
  teamName: string;
  area: ZonePolygon;
  createdAt: string;
  updatedAt: string;
}
export const zonesKey = ["team-zones"] as const;
export const allZonesKey = [...zonesKey, "all"] as const;
export const teamZoneKey = (teamId: number) =>
  [...zonesKey, "team", teamId] as const;
export async function getZones(signal?: AbortSignal): Promise<TeamZone[]> {
  return (await http.get<TeamZone[]>("/zones", { signal })).data;
}
export async function getTeamZone(
  teamId: number,
  signal?: AbortSignal,
): Promise<TeamZone | null> {
  return (await http.get<TeamZone | null>(`/teams/${teamId}/zone`, { signal }))
    .data;
}
export async function putTeamZone(
  teamId: number,
  area: ZonePolygon,
): Promise<TeamZone> {
  return (await http.put<TeamZone>(`/teams/${teamId}/zone`, { area })).data;
}
export async function deleteTeamZone(teamId: number): Promise<void> {
  await http.delete(`/teams/${teamId}/zone`);
}
