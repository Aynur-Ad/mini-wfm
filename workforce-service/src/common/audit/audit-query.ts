import type { DataSource } from 'typeorm';
import { RpcException } from '@nestjs/microservices';
import { requestContext } from '../logging/request-context.js';
export interface AuditQuery {
  page?: number;
  limit?: number;
  entityType?: string;
  entityId?: string;
  actorId?: number;
  action?: string;
  from?: string;
  to?: string;
}
export async function listAuditLogs(db: DataSource, q: AuditQuery = {}) {
  const fail = (code: number, message: string): never => {
    throw new RpcException({ statusCode: code, message });
  };
  if (requestContext.getStore()?.actor?.role !== 'ADMIN')
    fail(403, 'Denetim kayıtları yalnızca yöneticiye açıktır');
  const page = q.page ?? 1,
    limit = q.limit ?? 20;
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    fail(400, 'Geçersiz sayfalama');
  if (
    q.actorId !== undefined &&
    (!Number.isInteger(q.actorId) || q.actorId < 1)
  )
    fail(400, 'Geçersiz kullanıcı');
  if (
    q.entityType &&
    (!/^[a-z_]+$/.test(q.entityType) || q.entityType.length > 64)
  )
    fail(400, 'Geçersiz kayıt türü');
  if (q.entityId && q.entityId.length > 80) fail(400, 'Geçersiz kayıt kimliği');
  if (
    q.action &&
    ![
      'INSERT',
      'UPDATE',
      'DELETE',
      'LOGIN',
      'LOGOUT',
      'SESSION_REFRESH',
      'SESSION_EXPIRED',
    ].includes(q.action)
  )
    fail(400, 'Geçersiz işlem');
  for (const d of [q.from, q.to])
    if (
      d &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(d) ||
        Number.isNaN(Date.parse(d)) ||
        new Date(d).toISOString().slice(0, 10) !== d)
    )
      fail(400, 'Geçersiz tarih');
  if (q.from && q.to && q.from > q.to) fail(400, 'Geçersiz tarih aralığı');
  return db.transaction('REPEATABLE READ', async (m) => {
    const params = [
        q.entityType ?? null,
        q.entityId ?? null,
        q.actorId ?? null,
        q.action ?? null,
        q.from ?? null,
        q.to ?? null,
      ],
      where = `WHERE ($1::text IS NULL OR entity_type=$1) AND ($2::text IS NULL OR entity_id=$2) AND ($3::int IS NULL OR actor_id=$3) AND ($4::text IS NULL OR action=$4) AND ($5::date IS NULL OR created_at>=($5::date::timestamp AT TIME ZONE 'Europe/Istanbul')) AND ($6::date IS NULL OR created_at<(($6::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul'))`;
    const [count] = await m.query(
      `SELECT count(*)::int total FROM workforce.audit_log ${where}`,
      params,
    );
    const data = await m.query(
      `SELECT id::text,entity_type AS "entityType",entity_id AS "entityId",action,actor_id AS "actorId",actor_name AS "actorName",actor_role AS "actorRole",actor_source AS "actorSource",database_user AS "databaseUser",correlation_id AS "correlationId",changed_fields AS "changedFields",before_data AS before,after_data AS after,created_at AS "createdAt",transaction_id::text AS "transactionId" FROM workforce.audit_log ${where} ORDER BY id DESC LIMIT $7 OFFSET $8`,
      [...params, limit, (page - 1) * limit],
    );
    return { data, total: count.total, page, limit };
  });
}
