import { useQuery } from "@tanstack/react-query";
import { collectPages } from "../api/collect-pages";
import { getTeams } from "../api/teams.api";
import { getWorkforceUsers } from "../api/workforce-users.api";

export function useWorkspaceTeams() {
  return useQuery({
    queryKey: ["teams", "table"],
    queryFn: ({ signal }) =>
      collectPages((page) => getTeams({ page, limit: 100 }, signal)),
  });
}
export function useWorkspacePeople() {
  return useQuery({
    queryKey: ["workforce-users", "list", "table"],
    queryFn: ({ signal }) =>
      collectPages((page) => getWorkforceUsers({ page, limit: 100 }, signal)),
  });
}
