import { http } from "./http";
import type { Team } from "../types";

export type TeamOption = Pick<Team, "id" | "name" | "isActive">;
export async function getTeamOptions(signal: AbortSignal) {
  return (await http.get<TeamOption[]>("/teams/options", { signal })).data;
}
