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
