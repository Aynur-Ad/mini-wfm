import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
export interface AccountNotification {
  id: number;
  type: string;
  title: string;
  body: string;
  createdAt: Date;
  readAt: Date | null;
  entityType: string | null;
  entityId: number | null;
}
const fields =
  'id,type,title,body,created_at AS "createdAt",read_at AS "readAt",entity_type AS "entityType",entity_id AS "entityId"';
function id(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 2147483647)
    throw new RpcException({ statusCode: 400, message: 'Geçersiz ID' });
}
@Injectable()
export class AccountNotificationsService {
  constructor(private readonly source: DataSource) {}
  async list(accountId: number, page = 1, unreadOnly = false) {
    id(accountId);
    id(page);
    if (typeof unreadOnly !== 'boolean')
      throw new RpcException({
        statusCode: 400,
        message: 'Geçersiz okunmamış filtresi',
      });
    // One statement, one snapshot: count and page stay consistent during mark-as-read.
    const [result] = await this.source.query<
      { data: AccountNotification[]; total: number }[]
    >(
      `WITH own AS (SELECT * FROM notification.notification WHERE account_id=$1 AND ($2::boolean=false OR read_at IS NULL))
   SELECT (SELECT COUNT(*)::int FROM own) AS total,COALESCE((SELECT json_agg(n ORDER BY n."createdAt" DESC,n.id DESC) FROM (SELECT ${fields} FROM own ORDER BY created_at DESC,id DESC LIMIT 10 OFFSET $3) n),'[]'::json) AS data`,
      [accountId, unreadOnly, (page - 1) * 10],
    );
    return { ...result, page, limit: 10 };
  }
  async count(accountId: number) {
    id(accountId);
    const [row] = await this.source.query<{ count: number }[]>(
      'SELECT COUNT(*)::int AS count FROM notification.notification WHERE account_id=$1 AND read_at IS NULL',
      [accountId],
    );
    return row;
  }
  async read(accountId: number, notificationId: number) {
    id(accountId);
    id(notificationId);
    // PostgreSQL sürücüsü UPDATE/DELETE için [records, affected] döndürür.
    const [[row]] = await this.source.query<[AccountNotification[], number]>(
      `UPDATE notification.notification SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE account_id=$1 AND id=$2 RETURNING ${fields}`,
      [accountId, notificationId],
    );
    if (!row)
      throw new RpcException({
        statusCode: 404,
        message: 'Bildirim bulunamadı',
      });
    return row;
  }
  async readAll(accountId: number) {
    id(accountId);
    const [rows] = await this.source.query<[{ id: number }[], number]>(
      'UPDATE notification.notification SET read_at=CURRENT_TIMESTAMP WHERE account_id=$1 AND read_at IS NULL RETURNING id',
      [accountId],
    );
    return { updated: rows.length };
  }
  async purge(now = new Date()) {
    if (!Number.isFinite(now.getTime()))
      throw new RangeError('Geçersiz temizlik zamanı');
    const [rows] = await this.source.query<[{ id: number }[], number]>(
      'DELETE FROM notification.notification WHERE read_at IS NOT NULL AND created_at < $1 RETURNING id',
      [new Date(now.getTime() - 90 * 86400000)],
    );
    return rows.length;
  }
}
