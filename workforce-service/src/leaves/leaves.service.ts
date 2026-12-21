import { stageNotifications } from '../common/outbox/notification-outbox.js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import { countWorkdays, dateDay } from './calc/workdays.js';
import { HOLIDAYS } from '../shifts/calc/holidays.js';
import { leaveTransition } from './leave-status.js';
import type { LeaveStatus } from './leave-status.js';
import { turkeyDay } from '../dashboard/dashboard.service.js';
import { requestContext } from '../common/logging/request-context.js';
import {
  AccountEventsPublisher,
  leaveEvent,
} from './account-events.publisher.js';
export interface LeaveRow {
  id: number;
  workforceUserId: number;
  personName: string;
  type: string;
  startDate: string;
  endDate: string;
  workdays: number;
  reason: string | null;
  status: LeaveStatus;
  createdById: number;
  createdByName: string;
  decidedById: number | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface LeaveQuery {
  page?: number;
  limit?: number;
  status?: string;
  workforceUserId?: number;
  from?: string;
  to?: string;
}
const fields = `l.id,l.workforce_user_id AS "workforceUserId",u.first_name||' '||u.last_name AS "personName",l.type,to_char(l.start_date,'YYYY-MM-DD') AS "startDate",to_char(l.end_date,'YYYY-MM-DD') AS "endDate",l.workdays::float AS workdays,l.reason,l.status,l.created_by_id AS "createdById",a.username AS "createdByName",l.decided_by_id AS "decidedById",l.decided_at AS "decidedAt",l.decision_note AS "decisionNote",l.created_at AS "createdAt",l.updated_at AS "updatedAt"`;
const joins =
  'FROM workforce.leave_request l JOIN workforce.workforce_user u ON u.id=l.workforce_user_id JOIN workforce.account a ON a.id=l.created_by_id';
function fail(statusCode: number, message: string): never {
  throw new RpcException({ statusCode, message });
}
@Injectable()
export class LeavesService {
  constructor(
    private readonly source: DataSource,
    private readonly events: AccountEventsPublisher,
  ) {}
  private actor() {
    const actor = requestContext.getStore()?.actor;
    if (!actor || actor.role === 'VIEWER')
      fail(403, 'Bu işlem için yetkiniz yok');
    return actor;
  }
  async list(q: LeaveQuery = {}) {
    const page = q.page ?? 1,
      limit = q.limit ?? 10;
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 2147483647 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      fail(400, 'Geçersiz sayfalama');
    if (
      q.status &&
      !['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(
        q.status,
      )
    )
      fail(400, 'Geçersiz durum');
    if (
      q.workforceUserId !== undefined &&
      (!Number.isInteger(q.workforceUserId) || q.workforceUserId < 1)
    )
      fail(400, 'Geçersiz personel');
    try {
      if (q.from) dateDay(q.from);
      if (q.to) dateDay(q.to);
    } catch {
      fail(400, 'Geçersiz tarih');
    }
    if (q.from && q.to && q.from > q.to) fail(400, 'Geçersiz tarih aralığı');
    const params = [
      q.status ?? null,
      q.workforceUserId ?? null,
      q.from ?? null,
      q.to ?? null,
    ];
    const where = `WHERE ($1::text IS NULL OR l.status::text=$1) AND ($2::int IS NULL OR l.workforce_user_id=$2) AND ($3::date IS NULL OR l.end_date>=$3) AND ($4::date IS NULL OR l.start_date<=$4)`;
    return this.source.transaction('REPEATABLE READ', async (m) => {
      const [count] = await m.query<{ total: number }[]>(
        `SELECT count(*)::int AS total ${joins} ${where}`,
        params,
      );
      const data = await m.query<LeaveRow[]>(
        `SELECT ${fields} ${joins} ${where} ORDER BY l.created_at DESC,l.id DESC LIMIT $5 OFFSET $6`,
        [...params, limit, (page - 1) * limit],
      );
      return { data, total: count.total, page, limit };
    });
  }
  async find(id: number): Promise<LeaveRow> {
    const [row] = await this.source.query<LeaveRow[]>(
      `SELECT ${fields} ${joins} WHERE l.id=$1`,
      [id],
    );
    if (!row) fail(404, 'İzin talebi bulunamadı');
    return row;
  }
  async create(
    d: {
      workforceUserId: number;
      type: string;
      startDate: string;
      endDate: string;
      reason?: string;
    },
    now = new Date(),
  ) {
    const actor = this.actor();
    let workdays: number;
    try {
      workdays = countWorkdays(d.startDate, d.endDate, HOLIDAYS);
    } catch (e) {
      fail(400, e instanceof Error ? e.message : 'Geçersiz tarih');
    }
    if (d.startDate < turkeyDay(now))
      fail(400, 'Başlangıç bugünden önce olamaz');
    if (!workdays) fail(400, 'Seçilen aralıkta iş günü yok');
    if (!['ANNUAL', 'SICK', 'UNPAID', 'OTHER'].includes(d.type))
      fail(400, 'Geçersiz izin türü');
    if ((d.reason?.length ?? 0) > 500)
      fail(400, 'Açıklama en fazla 500 karakter olabilir');
    const { id, event } = await this.source.transaction(async (m) => {
      const [person] = await m.query<{ active: boolean; name: string }[]>(
        "SELECT is_active AS active,first_name||' '||last_name AS name FROM workforce.workforce_user WHERE id=$1 FOR UPDATE",
        [d.workforceUserId],
      );
      if (!person) fail(404, 'Personel bulunamadı');
      if (!person.active) fail(409, 'Pasif personel için izin talep edilemez');
      const conflicts = await m.query(
        `SELECT id FROM workforce.leave_request WHERE workforce_user_id=$1 AND status IN ('PENDING','APPROVED') AND start_date<=$3 AND end_date>=$2 LIMIT 1`,
        [d.workforceUserId, d.startDate, d.endDate],
      );
      if (conflicts.length)
        fail(
          409,
          'Personelin bu tarihlerde bekleyen veya onaylı izin talebi var',
        );
      const [row] = await m.query<{ id: number }[]>(
        `INSERT INTO workforce.leave_request(workforce_user_id,type,start_date,end_date,workdays,reason,created_by_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [
          d.workforceUserId,
          d.type,
          d.startDate,
          d.endDate,
          workdays,
          d.reason?.trim() || null,
          actor.id,
        ],
      );
      const admins = await m.query<{ id: number }[]>(
        `SELECT id FROM workforce.account WHERE is_active=true AND role='ADMIN'`,
      );
      const event = leaveEvent({
        entityId: row.id,
        recipientAccountIds: admins.map((a) => a.id),
        title: 'Yeni izin talebi',
        body: `Yeni izin talebi: ${person.name}, ${String(workdays).replace('.', ',')} iş günü`,
      });
      await stageNotifications(m, [
        { topic: 'leaveRequested', payload: event },
      ]);
      return { id: row.id, event };
    });
    await this.events.publish('leaveRequested', event);
    return this.find(id);
  }
  async decide(
    id: number,
    action: 'approve' | 'reject' | 'cancel',
    note?: string,
    now = new Date(),
  ) {
    const actor = this.actor();
    if (note !== undefined && (typeof note !== 'string' || note.length > 500))
      fail(400, 'Karar notu en fazla 500 karakter olabilir');
    if (action === 'reject' && !note?.trim()) fail(400, 'Ret için not zorunlu');
    const initial = await this.find(id);
    const next = leaveTransition(
      initial.status,
      action,
      actor.role,
      initial.startDate,
      turkeyDay(now),
    );
    if (typeof next !== 'string') fail(next.statusCode, next.message);
    const decision = await this.source.transaction(async (m) => {
      await m.query(
        'SELECT id FROM workforce.workforce_user WHERE id=$1 FOR UPDATE',
        [initial.workforceUserId],
      );
      if (action === 'approve') {
        const [shift] = await m.query<{ description: string }[]>(
          `SELECT to_char(start_at AT TIME ZONE 'Europe/Istanbul','DD.MM.YYYY HH24:MI')||'–'||to_char(end_at AT TIME ZONE 'Europe/Istanbul','HH24:MI') AS description FROM workforce.shift WHERE workforce_user_id=$1 AND start_at < (($3::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul') AND end_at > ($2::date::timestamp AT TIME ZONE 'Europe/Istanbul') ORDER BY start_at LIMIT 1`,
          [initial.workforceUserId, initial.startDate, initial.endDate],
        );
        if (shift)
          fail(
            409,
            `Bu tarihlerde personelin vardiyası var: ${shift.description}`,
          );
      }
      const [rows] = await m.query<[{ id: number }[], number]>(
        `UPDATE workforce.leave_request SET status=$2,decided_by_id=$3,decided_at=$4,decision_note=$5,updated_at=$4 WHERE id=$1 AND status=$6 RETURNING id`,
        [id, next, actor.id, now, note?.trim() || null, initial.status],
      );
      if (!rows.length) fail(409, 'Talep başka biri tarafından güncellendi');
      const row = initial,
        label = {
          approve: 'onaylandı',
          reject: 'reddedildi',
          cancel: 'iptal edildi',
        }[action];
      const dateLabel = new Intl.DateTimeFormat('tr-TR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).format(new Date(row.endDate + 'T00:00:00Z'));
      const event = leaveEvent({
        entityId: id,
        recipientAccountIds: [row.createdById],
        title: `İzin talebiniz ${label}`,
        body: `İzin talebiniz ${label}: ${row.personName}, ${row.startDate === row.endDate ? '' : Number(row.startDate.slice(8)) + '–'}${dateLabel}`,
      });
      await stageNotifications(m, [{ topic: 'leaveDecided', payload: event }]);
      return event;
    });
    await this.events.publish('leaveDecided', decision);
    return this.find(id);
  }
}
