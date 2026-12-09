import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { normalizePolygon } from '../common/geo/polygon.js';
import type { GeoPolygon } from '../common/geo/polygon.js';
import { pointTransformer } from '../common/geo/point.transformer.js';
import type { Point } from '../common/geo/point.transformer.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
export interface ZoneResponse {
  id: number;
  teamId: number;
  teamName: string;
  area: GeoPolygon;
  createdAt: Date | string;
  updatedAt: Date | string;
}
export interface ZoneMatch {
  teamId: number;
  teamName: string;
}
function fail(statusCode: number, message: string): never {
  throw new RpcException({ statusCode, message });
}
const projection = `z.id,z.team_id AS "teamId",t.name AS "teamName",ST_AsGeoJSON(z.area,6)::json AS area,z.created_at AS "createdAt",z.updated_at AS "updatedAt"`;

@Injectable()
export class ZonesService {
  constructor(private readonly source: DataSource) {}
  private checkId(id: number): void {
    if (!Number.isInteger(id) || id < 1 || id > 2147483647)
      fail(400, 'Geçersiz ekip ID');
  }
  private admin(): void {
    const actor = requestContext.getStore()?.actor;
    if (!actor) fail(401, 'İşlemi yapan kullanıcı bilgisi eksik');
    if (actor.role !== AccountRole.ADMIN)
      fail(403, 'Bu işlem için Yönetici yetkisi gerekir');
  }
  private async team(
    id: number,
    manager: EntityManager,
    lock = false,
  ): Promise<void> {
    const rows = await manager.query<{ id: number }[]>(
      `SELECT id FROM workforce.team WHERE id=$1${lock ? ' FOR UPDATE' : ''}`,
      [id],
    );
    if (!rows.length) fail(404, 'Ekip bulunamadı');
  }
  async list(): Promise<ZoneResponse[]> {
    return this.source.manager.query<ZoneResponse[]>(
      `SELECT ${projection} FROM workforce.team_zone z JOIN workforce.team t ON t.id=z.team_id ORDER BY z.team_id`,
    );
  }
  async get(teamId: number): Promise<ZoneResponse | null> {
    this.checkId(teamId);
    // One statement keeps the team/zone response consistent during concurrent deletion.
    const [row] = await this.source.manager.query<
      { found: boolean; zone: ZoneResponse | null }[]
    >(
      `SELECT EXISTS(SELECT 1 FROM workforce.team WHERE id=$1) AS found,
       (SELECT row_to_json(result) FROM (SELECT ${projection} FROM workforce.team_zone z JOIN workforce.team t ON t.id=z.team_id WHERE z.team_id=$1) result) AS zone`,
      [teamId],
    );
    if (!row.found) fail(404, 'Ekip bulunamadı');
    return row.zone;
  }
  async put(teamId: number, value: unknown): Promise<ZoneResponse> {
    this.admin();
    this.checkId(teamId);
    let area: GeoPolygon;
    try {
      area = normalizePolygon(value);
    } catch (error) {
      fail(400, error instanceof Error ? error.message : 'Geçersiz poligon');
    }
    const json = JSON.stringify(area);
    return this.source.transaction(async (manager) => {
      // All zone writes share one transaction-scoped lock. A second writer rechecks after the first commit.
      await manager.query('SELECT pg_advisory_xact_lock($1)', [530053]);
      await this.team(teamId, manager, true);
      const [validation] = await manager.query<{ valid: boolean }[]>(
        `SELECT ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON($1::text),4326),0) AS valid`,
        [json],
      );
      if (!validation.valid)
        fail(
          400,
          'Poligon geçersiz; kendini kesen veya alan oluşturmayan poligon kaydedilemez',
        );
      const [conflict] = await manager.query<{ teamName: string }[]>(
        `WITH candidate AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1::text),4326)::geography AS area)
         SELECT t.name AS "teamName" FROM workforce.team_zone z JOIN workforce.team t ON t.id=z.team_id CROSS JOIN candidate p
         WHERE z.team_id<>$2 AND z.area && p.area
           AND ST_Intersects(z.area::geometry,p.area::geometry)
           AND NOT ST_Touches(z.area::geometry,p.area::geometry)
         ORDER BY z.team_id LIMIT 1`,
        [json, teamId],
      );
      if (conflict)
        fail(409, `Bölge, ${conflict.teamName} ekibinin bölgesiyle çakışıyor`);
      await manager.query(
        `INSERT INTO workforce.team_zone(team_id,area) VALUES($1,ST_SetSRID(ST_GeomFromGeoJSON($2::text),4326)::geography)
         ON CONFLICT(team_id) DO UPDATE SET area=EXCLUDED.area,updated_at=clock_timestamp()`,
        [teamId, json],
      );
      const [row] = await manager.query<ZoneResponse[]>(
        `SELECT ${projection} FROM workforce.team_zone z JOIN workforce.team t ON t.id=z.team_id WHERE z.team_id=$1`,
        [teamId],
      );
      return row;
    });
  }
  async remove(teamId: number): Promise<void> {
    this.admin();
    this.checkId(teamId);
    await this.source.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [530053]);
      await this.team(teamId, manager, true);
      await manager.query('DELETE FROM workforce.team_zone WHERE team_id=$1', [
        teamId,
      ]);
    });
  }
  async forLocation(
    point: Point | null | undefined,
  ): Promise<ZoneMatch | null> {
    if (!point) return null;
    const json = JSON.stringify(pointTransformer.to(point));
    // Boundary points are included. A shared boundary is resolved deterministically by team ID.
    const [zone] = await this.source.manager.query<ZoneMatch[]>(
      `SELECT z.team_id AS "teamId",t.name AS "teamName" FROM workforce.team_zone z JOIN workforce.team t ON t.id=z.team_id
       WHERE ST_Covers(z.area,ST_SetSRID(ST_GeomFromGeoJSON($1::text),4326)::geography) ORDER BY z.team_id LIMIT 1`,
      [json],
    );
    return zone ?? null;
  }
}
