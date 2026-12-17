import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { DashboardSummary } from './dashboard-summary.js';
export function turkeyDay(now: Date): string {
  if (!Number.isFinite(now.getTime()))
    throw new RangeError('Geçersiz özet zamanı');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
@Injectable()
export class DashboardService {
  constructor(private readonly source: DataSource) {}
  async buildSummary(now: Date = new Date()): Promise<DashboardSummary> {
    const day = turkeyDay(now);
    // PostgreSQL computes midnight in Europe/Istanbul, not the host/database session timezone.
    return this.source.transaction('REPEATABLE READ', async (m) => {
      const [totals] = await m.query<
        {
          openWorkOrders: number;
          overdueWorkOrders: number;
          urgentOpenWorkOrders: number;
          unassignedOpenWorkOrders: number;
          completedToday: number;
          pendingLeaves: number;
          onLeaveToday: number;
        }[]
      >(
        `SELECT
    COUNT(*)::int AS "openWorkOrders",
    COUNT(*) FILTER (WHERE due_at < $1)::int AS "overdueWorkOrders",
    COUNT(*) FILTER (WHERE priority = 'URGENT')::int AS "urgentOpenWorkOrders",
    COUNT(*) FILTER (WHERE team_id IS NULL)::int AS "unassignedOpenWorkOrders",
    (SELECT COUNT(DISTINCT work_order_id)::int FROM workforce.work_order_status_history WHERE to_status='COMPLETED' AND changed_at >= ($2::date::timestamp AT TIME ZONE 'Europe/Istanbul') AND changed_at < (($2::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul')) AS "completedToday",
    (SELECT count(*)::int FROM workforce.leave_request WHERE status='PENDING') AS "pendingLeaves",
    (SELECT count(DISTINCT workforce_user_id)::int FROM workforce.leave_request WHERE status='APPROVED' AND start_date<=$2::date AND end_date>=$2::date) AS "onLeaveToday"
    FROM workforce.work_order WHERE status IN ('OPEN','ASSIGNED','IN_PROGRESS')`,
        [now, day],
      );
      const [staff] = await m.query<{ count: number; totalActive: number }[]>(
        `SELECT
    (SELECT COUNT(DISTINCT s.workforce_user_id)::int FROM workforce.shift s JOIN workforce.workforce_user u ON u.id=s.workforce_user_id WHERE u.is_active=true AND s.start_at < (($1::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul') AND s.end_at > ($1::date::timestamp AT TIME ZONE 'Europe/Istanbul')) AS count,
    (SELECT COUNT(*)::int FROM workforce.workforce_user WHERE is_active=true) AS "totalActive"`,
        [day],
      );
      const days = await m.query<DashboardSummary['last7Days']>(
        `WITH days AS (SELECT generate_series($1::date-6,$1::date,interval '1 day')::date AS day),
    opened AS (SELECT (created_at AT TIME ZONE 'Europe/Istanbul')::date AS day,COUNT(*)::int AS count FROM workforce.work_order WHERE created_at >= (($1::date-6)::timestamp AT TIME ZONE 'Europe/Istanbul') AND created_at < (($1::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul') GROUP BY 1),
    completed AS (SELECT (changed_at AT TIME ZONE 'Europe/Istanbul')::date AS day,COUNT(DISTINCT work_order_id)::int AS count FROM workforce.work_order_status_history WHERE to_status='COMPLETED' AND changed_at >= (($1::date-6)::timestamp AT TIME ZONE 'Europe/Istanbul') AND changed_at < (($1::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul') GROUP BY 1)
    SELECT to_char(d.day,'YYYY-MM-DD') AS date,COALESCE(o.count,0)::int AS opened,COALESCE(c.count,0)::int AS completed FROM days d LEFT JOIN opened o USING(day) LEFT JOIN completed c USING(day) ORDER BY d.day`,
        [day],
      );
      const teams = await m.query<DashboardSummary['byTeam']>(
        `SELECT t.id AS "teamId",t.name AS "teamName",COUNT(w.id)::int AS "openWorkOrders",COUNT(w.id) FILTER(WHERE w.due_at < $1)::int AS "overdueWorkOrders" FROM workforce.team t LEFT JOIN workforce.work_order w ON w.team_id=t.id AND w.status IN ('OPEN','ASSIGNED','IN_PROGRESS') WHERE t.is_active=true GROUP BY t.id,t.name ORDER BY t.id`,
        [now],
      );
      return {
        ...totals,
        staffOnShiftToday: staff,

        last7Days: days,
        byTeam: teams,
        generatedAt: now.toISOString(),
      };
    });
  }
}
