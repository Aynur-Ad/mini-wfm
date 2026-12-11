import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
export interface FailureAnalysisQuery {
  from?: string;
  to?: string;
  teamId?: number;
  reasonCode?: string;
}
export interface FailureAnalysisRow {
  faultCodeVersion: string;
  reasonCode: string | null;
  causeCode: string | null;
  rootCauseCode: string | null;
  resolutionCode: string | null;
  count: number;
  timedCount: number;
  completedCount: number;
  averageMinutes: number | null;
}
@Injectable()
export class FailureAnalysisService {
  constructor(private readonly source: DataSource) {}
  async analyze(
    query: FailureAnalysisQuery = {},
  ): Promise<FailureAnalysisRow[]> {
    const from = query.from ? new Date(query.from) : null,
      to = query.to ? new Date(query.to) : null;
    if (
      !!from !== !!to ||
      (from &&
        to &&
        (!Number.isFinite(from.getTime()) ||
          !Number.isFinite(to.getTime()) ||
          to <= from ||
          to.getTime() - from.getTime() > 366 * 86400000)) ||
      (query.teamId !== undefined &&
        (!Number.isInteger(query.teamId) || query.teamId < 1)) ||
      (query.reasonCode !== undefined &&
        !/^ARZ-[A-Z0-9]{2}$/.test(query.reasonCode))
    )
      throw new RpcException({
        statusCode: 400,
        message: 'Geçersiz arıza analiz filtresi',
      });
    return this.source.query<FailureAnalysisRow[]>(
      `
   WITH normalized AS (
    SELECT id, fault_code_version,
     NULLIF(REGEXP_REPLACE(reason_code, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '') AS reason_code,
     NULLIF(REGEXP_REPLACE(cause_code, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '') AS cause_code,
     NULLIF(REGEXP_REPLACE(root_cause_code, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '') AS root_cause_code,
     NULLIF(REGEXP_REPLACE(resolution_code, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '') AS resolution_code,
     status
    FROM workforce.work_order
    WHERE ($1::timestamptz IS NULL OR created_at >= $1)
     AND ($2::timestamptz IS NULL OR created_at < $2)
     AND ($3::int IS NULL OR team_id = $3)
   ), filtered AS (
    SELECT *, CASE WHEN reason_code IS NULL AND cause_code IS NULL
     AND root_cause_code IS NULL AND resolution_code IS NULL
     THEN '' ELSE fault_code_version END AS analysis_version
    FROM normalized WHERE ($4::varchar IS NULL OR reason_code = $4)
   ), timing AS (
    SELECT h.work_order_id,
     MIN(h.changed_at) FILTER (WHERE h.to_status = 'IN_PROGRESS') AS started,
     MAX(h.changed_at) FILTER (WHERE h.to_status = 'COMPLETED') AS completed
    FROM workforce.work_order_status_history h JOIN filtered f ON f.id = h.work_order_id
    GROUP BY h.work_order_id
   ), measured AS (
    SELECT f.*, CASE WHEN f.status = 'COMPLETED' AND timing.completed >= timing.started
     THEN EXTRACT(EPOCH FROM (timing.completed - timing.started))/60.0 ELSE NULL END AS minutes
    FROM filtered f LEFT JOIN timing ON timing.work_order_id = f.id
   )
   SELECT analysis_version AS "faultCodeVersion", reason_code AS "reasonCode", cause_code AS "causeCode",
    root_cause_code AS "rootCauseCode", resolution_code AS "resolutionCode", COUNT(*)::int AS count,
    (COUNT(*) FILTER (WHERE status = 'COMPLETED'))::int AS "completedCount",
    COUNT(minutes)::int AS "timedCount", AVG(minutes)::double precision AS "averageMinutes"
   FROM measured GROUP BY analysis_version, reason_code, cause_code, root_cause_code, resolution_code
   ORDER BY count DESC, analysis_version, reason_code, cause_code, root_cause_code, resolution_code`,
      [from, to, query.teamId ?? null, query.reasonCode ?? null],
    );
  }
}
