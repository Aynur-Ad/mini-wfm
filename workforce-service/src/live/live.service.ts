import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import { normalizePoint } from '../common/geo/point.transformer.js';
export interface RecordLocation {
  lat: number;
  lng: number;
  recordedAt: string;
}
export interface LiveLocation {
  id: number;
  firstName: string;
  lastName: string;
  teamId: number | null;
  teamName: string | null;
  location: { lat: number; lng: number };
  recordedAt: Date;
}
function fail(statusCode: number, message: string): never {
  throw new RpcException({ statusCode, message });
}
function idCheck(id: number) {
  if (!Number.isInteger(id) || id < 1 || id > 2147483647)
    fail(400, 'Geçersiz ID');
}
const projection = `u.id,u.first_name AS "firstName",u.last_name AS "lastName",u.team_id AS "teamId",t.name AS "teamName",
json_build_object('lat',ST_Y(l.location::geometry),'lng',ST_X(l.location::geometry)) AS location,l.recorded_at AS "recordedAt"`;
const online = `u.is_active=true AND l.recorded_at > CURRENT_TIMESTAMP - INTERVAL '5 minutes'`;
@Injectable()
export class LiveService {
  constructor(private readonly source: DataSource) {}
  private authorize(write = false) {
    const actor = requestContext.getStore()?.actor;
    if (!actor) fail(401, 'İşlemi yapan kullanıcı bilgisi eksik');
    if (
      write
        ? actor.role !== AccountRole.ADMIN
        : !Object.values(AccountRole).includes(actor.role)
    )
      fail(403, 'Bu işlem için yetkiniz yok');
  }
  async record(
    userId: number,
    dto: RecordLocation,
  ): Promise<{ updated: boolean }> {
    this.authorize(true);
    idCheck(userId);
    let point;
    try {
      point = normalizePoint(dto);
    } catch {
      fail(400, 'Konum Türkiye sınırları dışında');
    }
    if (
      !point ||
      typeof dto?.recordedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(
        dto.recordedAt,
      )
    )
      fail(400, 'Geçersiz recordedAt');
    const [year, month, day] = dto.recordedAt
      .slice(0, 10)
      .split('-')
      .map(Number);
    const calendar = new Date(0);
    calendar.setUTCFullYear(year, month - 1, day);
    if (
      calendar.getUTCFullYear() !== year ||
      calendar.getUTCMonth() !== month - 1 ||
      calendar.getUTCDate() !== day
    )
      fail(400, 'Geçersiz recordedAt');
    const recordedAt = new Date(dto.recordedAt);
    if (
      !Number.isFinite(recordedAt.getTime()) ||
      recordedAt.getTime() > Date.now() + 60000
    )
      fail(400, 'recordedAt geçersiz veya bir dakikadan fazla ileride');
    return this.source.transaction(async (manager) => {
      // Lock the personnel row so deactivation/deletion cannot race this write.
      const [user] = await manager.query<{ isActive: boolean }[]>(
        'SELECT is_active AS "isActive" FROM workforce.workforce_user WHERE id=$1 FOR UPDATE',
        [userId],
      );
      if (!user) fail(404, 'Personel bulunamadı');
      if (!user.isActive) fail(409, 'Pasif personele konum kaydedilemez');
      const rows = await manager.query<{ workforce_user_id: number }[]>(
        `
        INSERT INTO workforce.workforce_user_location AS saved (workforce_user_id,location,recorded_at)
        VALUES ($1,ST_SetSRID(ST_MakePoint($2,$3),4326)::geography,$4)
        ON CONFLICT (workforce_user_id) DO UPDATE SET location=EXCLUDED.location,recorded_at=EXCLUDED.recorded_at,updated_at=CURRENT_TIMESTAMP
        WHERE EXCLUDED.recorded_at > saved.recorded_at RETURNING workforce_user_id`,
        [userId, point.lng, point.lat, dto.recordedAt],
      );
      return { updated: rows.length > 0 };
    });
  }
  async locations(teamId?: number): Promise<LiveLocation[]> {
    this.authorize();
    if (teamId !== undefined) idCheck(teamId);
    return this.source.manager.query<LiveLocation[]>(
      `SELECT ${projection} FROM workforce.workforce_user_location l
      JOIN workforce.workforce_user u ON u.id=l.workforce_user_id LEFT JOIN workforce.team t ON t.id=u.team_id
      WHERE ${online}${teamId === undefined ? '' : ' AND u.team_id=$1'} ORDER BY u.id`,
      teamId === undefined ? [] : [teamId],
    );
  }
  async nearby(
    orderId: number,
    radius = 5000,
  ): Promise<(LiveLocation & { distanceM: number })[]> {
    this.authorize();
    idCheck(orderId);
    if (!Number.isFinite(radius) || radius < 1 || radius > 50000)
      fail(400, 'radius 1–50000 metre arasında olmalı');
    // One snapshot for existence, location and distance lookup.
    const [result] = await this.source.manager.query<
      {
        found: boolean;
        hasLocation: boolean;
        items: (LiveLocation & { distanceM: number })[];
      }[]
    >(
      `
      SELECT EXISTS(SELECT 1 FROM workforce.work_order WHERE id=$1) AS found,
      EXISTS(SELECT 1 FROM workforce.work_order WHERE id=$1 AND location IS NOT NULL) AS "hasLocation",
      COALESCE((SELECT json_agg(result ORDER BY result."distanceM", result.id) FROM (
        SELECT ${projection},ST_Distance(l.location,wo.location) AS "distanceM"
        FROM workforce.work_order wo JOIN workforce.workforce_user_location l ON ST_DWithin(l.location,wo.location,$2)
        JOIN workforce.workforce_user u ON u.id=l.workforce_user_id LEFT JOIN workforce.team t ON t.id=u.team_id
        WHERE wo.id=$1 AND ${online}
      ) result),'[]'::json) AS items`,
      [orderId, radius],
    );
    if (!result.found) fail(404, 'İş emri bulunamadı');
    if (!result.hasLocation) fail(409, 'İş emrinin konumu yok');
    return result.items;
  }
}
