import { useQuery } from "@tanstack/react-query";
import { getLiveStaff, liveStaffKey } from "../api/live-staff.api";
import { onlineStaff } from "../utils/live-staff";
import { useVisibleClock } from "./use-visible-polling";
export function useLiveStaff(enabled: boolean, teamId?: number) {
  const { active, now } = useVisibleClock(enabled);
  const query = useQuery({
    queryKey: liveStaffKey(teamId),
    queryFn: ({ signal }) => getLiveStaff(teamId, signal),
    enabled: active,
    refetchInterval: active ? 10_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
    retry: false,
  });
  return { ...query, now, items: onlineStaff(query.data ?? [], now, teamId) };
}
