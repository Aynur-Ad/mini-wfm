import { inventoryColumns } from './list-columns.js';
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { requestContext } from '../common/logging/request-context.js';
import { DefinitionsService } from './definitions.service.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
import { bad, positiveId, quantity, pageQuery } from './rules.js';
export interface StockChange {
  warehouseId?: number;
  fromWarehouseId?: number;
  toWarehouseId?: number;
  materialId: number;
  quantity: number;
  note?: string;
}
export interface MovementQuery {
  page?: number;
  limit?: number;
  table?: string;
  warehouseId?: number;
  materialId?: number;
  type?: string;
  from?: string;
  to?: string;
}
@Injectable()
export class StockService {
  constructor(
    private readonly db: DataSource,
    private readonly definitions: DefinitionsService,
    private readonly events: InventoryEventsPublisher,
  ) {}
  actor() {
    const a = requestContext.getStore()?.actor;
    if (!a || a.role === 'VIEWER') bad(403, 'Bu işlem için yetkiniz yok');
    return a.id;
  }
  async warehouse(m: EntityManager, id: number) {
    positiveId(id);
    const [w] = await m.query(
      'SELECT id,code,active FROM workforce.warehouse WHERE id=$1',
      [id],
    );
    if (!w) bad(404, 'Depo bulunamadı');
    if (!w.active) bad(409, 'Depo pasif');
    return w as { id: number; code: string; active: boolean };
  }
  async decrease(
    m: EntityManager,
    warehouseId: number,
    materialId: number,
    amount: number,
    required = false,
  ) {
    const [rows] = await m.query<
      [{ quantity: string; version: number }[], number]
    >(
      `UPDATE workforce.stock SET quantity=quantity-$3,version=version+1 WHERE warehouse_id=$1 AND material_id=$2 AND quantity>=$3 RETURNING quantity,version`,
      [warehouseId, materialId, amount],
    );
    if (!rows.length) {
      const [r] = await m.query(
        `SELECT w.code,m.code AS material,m.unit,COALESCE(s.quantity,0)::float AS quantity FROM workforce.warehouse w CROSS JOIN workforce.material m LEFT JOIN workforce.stock s ON s.warehouse_id=w.id AND s.material_id=m.id WHERE w.id=$1 AND m.id=$2`,
        [warehouseId, materialId],
      );
      bad(
        409,
        `Yetersiz stok: ${r.code}'de ${r.quantity} ${{ PIECE: 'adet', METER: 'metre', KG: 'kg' }[r.unit as 'PIECE' | 'METER' | 'KG']} ${r.material} var, ${amount} ${required ? 'gerekli' : 'istendi'}`,
      );
    }
    return rows[0];
  }
  async increase(
    m: EntityManager,
    warehouseId: number,
    materialId: number,
    amount: number,
  ) {
    return m.query(
      `INSERT INTO workforce.stock(warehouse_id,material_id,quantity) VALUES($1,$2,$3) ON CONFLICT(warehouse_id,material_id) DO UPDATE SET quantity=workforce.stock.quantity+EXCLUDED.quantity,version=workforce.stock.version+1 RETURNING quantity,version`,
      [warehouseId, materialId, amount],
    );
  }
  async move(type: 'IN' | 'OUT' | 'TRANSFER', d: StockChange) {
    const actor = this.actor();
    if (
      d.note !== undefined &&
      (typeof d.note !== 'string' || d.note.length > 500)
    )
      bad(400, 'Not en fazla 500 karakter');
    if (type === 'OUT' && !d.note?.trim()) bad(400, 'Çıkış için not zorunlu');
    const from =
        type === 'IN'
          ? null
          : positiveId(type === 'TRANSFER' ? d.fromWarehouseId : d.warehouseId),
      to =
        type === 'OUT'
          ? null
          : positiveId(type === 'TRANSFER' ? d.toWarehouseId : d.warehouseId);
    if (from === to) bad(400, 'Kaynak ve hedef aynı olamaz');
    const result = await this.db.transaction(async (m) => {
      const material = await this.definitions.material(m, d.materialId);
      if (material.isKit || !material.active)
        bad(400, 'Yalnızca aktif alt malzemelerin stoğu tutulur');
      quantity(d.quantity, material.unit);
      for (const id of [from, to]
        .filter((v): v is number => v !== null)
        .sort((a, b) => a - b))
        await this.warehouse(m, id);
      if (type === 'TRANSFER')
        await m.query(
          'SELECT warehouse_id FROM workforce.stock WHERE warehouse_id=ANY($1::int[]) AND material_id=$2 ORDER BY warehouse_id FOR UPDATE',
          [[from, to], d.materialId],
        );
      if (from !== null) await this.decrease(m, from, d.materialId, d.quantity);
      if (to !== null) await this.increase(m, to, d.materialId, d.quantity);
      const [row] = await m.query(
        `INSERT INTO workforce.stock_movement(type,material_id,from_warehouse_id,to_warehouse_id,quantity,actor_id,note) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,type,quantity::float AS quantity`,
        [
          type,
          d.materialId,
          from,
          to,
          d.quantity,
          actor,
          d.note?.trim() || null,
        ],
      );
      return row;
    });
    for (const id of [from, to])
      if (id !== null) await this.events.changed('stockChanged', id);
    return result;
  }
  async stock(
    id: number,
    q: {
      page?: number;
      limit?: number;
      table?: string;
      search?: string;
      hideZero?: boolean;
    } = {},
  ) {
    positiveId(id);
    const { page, limit } = pageQuery(q);
    await this.definitions.findWarehouse(id);
    return this.db.transaction('REPEATABLE READ', async (m) => {
      const where = `WHERE s.warehouse_id=$1 AND ($2::text IS NULL OR m.code ILIKE '%'||$2||'%' OR m.name ILIKE '%'||$2||'%') AND (NOT $3::boolean OR s.quantity>0)`,
        filter = inventoryColumns(
          'stock',
          q.table,
          [id, q.search ?? null, q.hideZero ?? false],
          'm.code,m.id',
          'm.id',
        ),
        args = filter.args;
      const [count] = await m.query(
        `SELECT count(*)::int total FROM workforce.stock s JOIN workforce.material m ON m.id=s.material_id ${where}${filter.extra}`,
        args,
      );
      const data = await m.query(
        `SELECT m.id AS "materialId",m.code,m.name,m.unit,s.quantity::float AS quantity,s.version FROM workforce.stock s JOIN workforce.material m ON m.id=s.material_id ${where}${filter.extra} ORDER BY ${filter.order} ${filter.paging}`,
        [...args, limit, (page - 1) * limit],
      );
      return { data, total: count.total, page, limit };
    });
  }
  async movements(q: MovementQuery = {}) {
    const { page, limit } = pageQuery(q);
    if (q.warehouseId) positiveId(q.warehouseId);
    if (q.materialId) positiveId(q.materialId);
    if (q.type && !['IN', 'OUT', 'TRANSFER', 'CONSUME'].includes(q.type))
      bad(400, 'Geçersiz hareket türü');
    for (const day of [q.from, q.to])
      if (
        day &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
          Number.isNaN(Date.parse(day)) ||
          new Date(day).toISOString().slice(0, 10) !== day)
      )
        bad(400, 'Geçersiz tarih');
    if (q.from && q.to && q.from > q.to) bad(400, 'Geçersiz tarih aralığı');
    return this.db.transaction('REPEATABLE READ', async (m) => {
      const filter = inventoryColumns(
          'movements',
          q.table,
          [
            q.warehouseId ?? null,
            q.materialId ?? null,
            q.type ?? null,
            q.from ?? null,
            q.to ?? null,
          ],
          's.created_at DESC,s.id DESC',
          's.id',
        ),
        args = filter.args;
      const source = `FROM workforce.stock_movement s JOIN workforce.material m ON m.id=s.material_id JOIN workforce.account a ON a.id=s.actor_id LEFT JOIN workforce.warehouse w ON w.id=s.from_warehouse_id LEFT JOIN workforce.warehouse v ON v.id=s.to_warehouse_id`;
      const where = `WHERE ($1::int IS NULL OR s.from_warehouse_id=$1 OR s.to_warehouse_id=$1) AND ($2::int IS NULL OR s.material_id=$2) AND ($3::text IS NULL OR s.type=$3) AND ($4::date IS NULL OR s.created_at>=($4::date::timestamp AT TIME ZONE 'Europe/Istanbul')) AND ($5::date IS NULL OR s.created_at<(($5::date+1)::timestamp AT TIME ZONE 'Europe/Istanbul'))`;
      const [count] = await m.query(
        `SELECT count(*)::int total ${source} ${where}${filter.extra}`,
        args,
      );
      const data = await m.query(
        `SELECT s.id,s.type,s.material_id AS "materialId",m.code AS "materialCode",m.unit,s.from_warehouse_id AS "fromWarehouseId",w.code AS "fromCode",s.to_warehouse_id AS "toWarehouseId",v.code AS "toCode",s.quantity::float AS quantity,s.note,s.work_order_id AS "workOrderId",s.created_at AS "createdAt",a.username AS "actorName" ${source} ${where}${filter.extra} ORDER BY ${filter.order} ${filter.paging}`,
        [...args, limit, (page - 1) * limit],
      );
      return { data, total: count.total, page, limit };
    });
  }
}
