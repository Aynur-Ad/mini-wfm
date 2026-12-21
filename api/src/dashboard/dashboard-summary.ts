export interface DashboardSummary {
  openWorkOrders: number;
  overdueWorkOrders: number;
  urgentOpenWorkOrders: number;
  unassignedOpenWorkOrders: number;
  completedToday: number;
  staffOnShiftToday: { count: number; totalActive: number };
  pendingLeaves: number;
  onLeaveToday: number;
  last7Days: { date: string; opened: number; completed: number }[];
  byTeam: {
    teamId: number;
    teamName: string;
    openWorkOrders: number;
    overdueWorkOrders: number;
  }[];
  generatedAt: string;
}
export function isDashboardSummary(value: unknown): value is DashboardSummary {
  if (!value || typeof value !== 'object') return false;
  const s = value as DashboardSummary,
    n = (v: unknown) =>
      typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
  return (
    [
      s.openWorkOrders,
      s.overdueWorkOrders,
      s.urgentOpenWorkOrders,
      s.unassignedOpenWorkOrders,
      s.completedToday,
      s.pendingLeaves,
      s.onLeaveToday,
      s.staffOnShiftToday?.count,
      s.staffOnShiftToday?.totalActive,
    ].every(n) &&
    typeof s.generatedAt === 'string' &&
    Number.isFinite(Date.parse(s.generatedAt)) &&
    Array.isArray(s.last7Days) &&
    s.last7Days.length === 7 &&
    s.last7Days.every(
      (d) =>
        typeof d.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(d.date) &&
        n(d.opened) &&
        n(d.completed),
    ) &&
    Array.isArray(s.byTeam) &&
    s.byTeam.every(
      (t) =>
        n(t.teamId) &&
        t.teamId > 0 &&
        typeof t.teamName === 'string' &&
        n(t.openWorkOrders) &&
        n(t.overdueWorkOrders),
    )
  );
}
