import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import type { EntityManager } from 'typeorm';
export interface LeaveRange {
  workforceUserId: number;
  startDate: string;
  endDate: string;
}
export function touchesLeave(leave: LeaveRange, start: Date, end: Date) {
  return (
    leave.startDate <=
      new Date(end.getTime() - 1 + 10800000).toISOString().slice(0, 10) &&
    leave.endDate >=
      new Date(start.getTime() + 10800000).toISOString().slice(0, 10)
  );
}
@Injectable()
export class LeaveGuard {
  async ranges(
    m: EntityManager,
    ids: number[],
    start: Date,
    end: Date,
  ): Promise<LeaveRange[]> {
    if (!ids.length) return [];
    return m.query(
      `SELECT workforce_user_id AS "workforceUserId",to_char(start_date,'YYYY-MM-DD') AS "startDate",to_char(end_date,'YYYY-MM-DD') AS "endDate" FROM workforce.leave_request WHERE status='APPROVED' AND workforce_user_id=ANY($1::int[]) AND start_date<=((($3::timestamptz-interval '1 microsecond') AT TIME ZONE 'Europe/Istanbul')::date) AND end_date>=(($2::timestamptz AT TIME ZONE 'Europe/Istanbul')::date)`,
      [ids, start, end],
    );
  }
  async assert(m: EntityManager, ids: number[], start: Date, end: Date) {
    const [row] = await this.ranges(m, ids, start, end);
    if (row) {
      const date = new Date(start.getTime() + 10800000)
        .toISOString()
        .slice(0, 10);
      const conflict = date > row.startDate ? date : row.startDate;
      throw new RpcException({
        statusCode: 409,
        message: `Personel ${conflict.split('-').reverse().join('.')} tarihinde izinli`,
      });
    }
  }
}
