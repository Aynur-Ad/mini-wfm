import { inventoryColumns } from './list-columns.js';
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { bad, positiveId, quantity, text, pageQuery } from './rules.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
export interface WarehouseInput {
  code: string;
  name: string;
  type: string;
  teamId?: number | null;
  location?: { lat: number; lng: number } | null;
  active?: boolean;
}
export interface MaterialInput {
  code: string;
  name: string;
  unit: string;
  isKit: boolean;
  active?: boolean;
}
const wh = `id,code,name,type,team_id AS "teamId",active,version,CASE WHEN location IS NULL THEN NULL ELSE json_build_object('lat',ST_Y(location::geometry),'lng',ST_X(location::geometry)) END AS location`;
const mat = `id,code,name,unit,is_kit AS "isKit",active,version`;
export interface MaterialRow {
  id: number;
  code: string;
  name: string;
  unit: string;
  isKit: boolean;
  active: boolean;
  version: number;
}
@Injectable()
export class DefinitionsService {
  constructor(
    private readonly db: DataSource,
    private readonly events: InventoryEventsPublisher,
  ) {}
  async list(
    kind: 'warehouses' | 'materials',
    q: {
      page?: number;
      limit?: number;
      table?: string;
      search?: string;
      active?: boolean;
    } = {},
  ) {
    const { page, limit } = pageQuery(q),
      table = kind === 'warehouses' ? 'warehouse' : 'material',
      fields = kind === 'warehouses' ? wh : mat;
    return this.db.transaction('REPEATABLE READ', async (m) => {
      const where = `WHERE ($1::text IS NULL OR code ILIKE '%'||$1||'%' OR name ILIKE '%'||$1||'%') AND ($2::boolean IS NULL OR active=$2)`,
        filter = inventoryColumns(
          kind,
          q.table,
          [q.search ?? null, q.active ?? null],
          'code,id',
          'id',
        ),
        params = filter.args;
      const [count] = await m.query(
        `SELECT count(*)::int total FROM workforce.${table} ${where}${filter.extra}`,
        params,
      );
      const data = await m.query(
        `SELECT ${fields} FROM workforce.${table} ${where}${filter.extra} ORDER BY ${filter.order} ${filter.paging}`,
        [...params, limit, (page - 1) * limit],
      );
      return { data, total: count.total, page, limit };
    });
  }
  async findWarehouse(id: number) {
    positiveId(id);
    const [row] = await this.db.query(
      `SELECT ${wh} FROM workforce.warehouse WHERE id=$1`,
      [id],
    );
    if (!row) bad(404, 'Depo bulunamadı');
    const links = await this.db.query(
      `SELECT to_warehouse_id AS "toWarehouseId",transfer_hours::float AS "transferHours" FROM workforce.warehouse_link WHERE from_warehouse_id=$1 ORDER BY to_warehouse_id`,
      [id],
    );
    return { ...row, links };
  }
  async findMaterial(id: number) {
    positiveId(id);
    const row = await this.material(this.db.manager, id);
    // UNION visits a shared component once, even if several kits reference it.
    const tree: Array<
      Pick<MaterialRow, 'id' | 'code' | 'unit'> & {
        components: { componentId: number; quantity: number }[];
      }
    > = row.isKit
      ? await this.db.query(
          `WITH RECURSIVE nodes(id) AS (
         SELECT id FROM workforce.material WHERE id=$1
         UNION
         SELECT c.component_id FROM workforce.material_component c
         JOIN nodes n ON n.id=c.kit_id
       )
       SELECT m.id, m.code, m.unit,
              COALESCE(json_agg(json_build_object(
                'componentId', c.component_id, 'quantity', c.quantity::float
              ) ORDER BY c.component_id) FILTER (WHERE c.component_id IS NOT NULL), '[]'::json) AS components
       FROM nodes n JOIN workforce.material m ON m.id=n.id
       LEFT JOIN workforce.material_component c ON c.kit_id=m.id
       GROUP BY m.id,m.code,m.unit ORDER BY m.id`,
          [id],
        )
      : [];
    const components = tree.find((node) => node.id === id)?.components ?? [];
    const substitutes = await this.db.query(
      `SELECT substitute_id AS "substituteId" FROM workforce.material_substitute WHERE material_id=$1 ORDER BY substitute_id`,
      [id],
    );
    return { ...row, components, substitutes, tree };
  }
  async material(m: EntityManager, id: number): Promise<MaterialRow> {
    positiveId(id);
    const [row] = await m.query(
      `SELECT ${mat} FROM workforce.material WHERE id=$1`,
      [id],
    );
    if (!row) bad(404, 'Malzeme bulunamadı');
    return row;
  }
  async warehouse(d: WarehouseInput, id?: number) {
    text(d.code, 40);
    text(d.name, 160);
    if (!['CENTRAL', 'REGIONAL', 'VEHICLE'].includes(d.type))
      bad(400, 'Geçersiz depo türü');
    if (d.active !== undefined && typeof d.active !== 'boolean')
      bad(400, 'Geçersiz aktiflik');
    if (d.type === 'VEHICLE') positiveId(d.teamId);
    else if (d.teamId != null || !d.location)
      bad(400, 'Sabit depo konumu zorunlu');
    if (
      d.location &&
      (!Number.isFinite(d.location.lat) ||
        !Number.isFinite(d.location.lng) ||
        Math.abs(d.location.lat) > 90 ||
        Math.abs(d.location.lng) > 180)
    )
      bad(400, 'Geçersiz konum');
    try {
      const rowId = await this.db.transaction(async (m) => {
        if (id) await this.findWarehouse(id);
        const args = [
          d.code.trim(),
          d.name.trim(),
          d.type,
          d.teamId ?? null,
          d.location?.lng ?? null,
          d.location?.lat ?? null,
          d.active ?? true,
        ];
        const point = `CASE WHEN $5::float IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($5,$6),4326)::geography END`;
        if (id) {
          await m.query(
            `UPDATE workforce.warehouse SET code=$1,name=$2,type=$3,team_id=$4,location=${point},active=$7,version=version+1 WHERE id=$8`,
            [...args, id],
          );
          return id;
        }
        const [r] = await m.query(
          `INSERT INTO workforce.warehouse(code,name,type,team_id,location,active) VALUES($1,$2,$3,$4,${point},$7) RETURNING id`,
          args,
        );
        return r.id as number;
      });
      await this.events.changed('warehouseChanged', rowId);
      return this.findWarehouse(rowId);
    } catch (e) {
      return this.databaseError(e);
    }
  }
  async saveMaterial(d: MaterialInput, id?: number) {
    text(d.code, 40);
    text(d.name, 160);
    if (
      !['PIECE', 'METER', 'KG'].includes(d.unit) ||
      typeof d.isKit !== 'boolean' ||
      (d.active !== undefined && typeof d.active !== 'boolean')
    )
      bad(400, 'Geçersiz malzeme');
    try {
      const rowId = await this.db.transaction(async (m) => {
        await m.query('SELECT pg_advisory_xact_lock(6673)');
        if (id) {
          const old = await this.material(m, id);
          if (old.unit !== d.unit || old.isKit !== d.isKit)
            bad(409, 'Birim ve kit türü sonradan değiştirilemez');
          await m.query(
            `UPDATE workforce.material SET code=$1,name=$2,active=$3,version=version+1 WHERE id=$4`,
            [d.code.trim(), d.name.trim(), d.active ?? true, id],
          );
          return id;
        }
        const [r] = await m.query(
          `INSERT INTO workforce.material(code,name,unit,is_kit,active) VALUES($1,$2,$3,$4,$5) RETURNING id`,
          [d.code.trim(), d.name.trim(), d.unit, d.isKit, d.active ?? true],
        );
        return r.id as number;
      });
      await this.events.changed('materialChanged', rowId);
      return this.findMaterial(rowId);
    } catch (e) {
      return this.databaseError(e);
    }
  }
  async links(
    id: number,
    links: { toWarehouseId: number; transferHours: number }[],
  ) {
    await this.findWarehouse(id);
    if (!Array.isArray(links) || links.length > 500)
      bad(400, 'Geçersiz bağlantılar');
    const ids = new Set<number>();
    for (const l of links) {
      positiveId(l.toWarehouseId);
      if (
        l.toWarehouseId === id ||
        ids.has(l.toWarehouseId) ||
        typeof l.transferHours !== 'number' ||
        !Number.isFinite(l.transferHours) ||
        l.transferHours < 0.5 ||
        l.transferHours > 72 ||
        Math.abs(l.transferHours * 100 - Math.round(l.transferHours * 100)) >
          0.00001
      )
        bad(400, 'Geçersiz bağlantı veya süre');
      ids.add(l.toWarehouseId);
    }
    try {
      await this.db.transaction(async (m) => {
        await m.query(
          'SELECT id FROM workforce.warehouse WHERE id=$1 FOR UPDATE',
          [id],
        );
        await m.query(
          'DELETE FROM workforce.warehouse_link WHERE from_warehouse_id=$1',
          [id],
        );
        for (const l of links)
          await m.query(
            'INSERT INTO workforce.warehouse_link VALUES($1,$2,$3)',
            [id, l.toWarehouseId, l.transferHours],
          );
        await m.query(
          'UPDATE workforce.warehouse SET version=version+1 WHERE id=$1',
          [id],
        );
      });
    } catch (e) {
      this.databaseError(e);
    }
    await this.events.changed('warehouseLinksChanged', id);
    return this.findWarehouse(id);
  }
  async components(
    id: number,
    items: { componentId: number; quantity: number }[],
  ) {
    if (!Array.isArray(items) || items.length > 500)
      bad(400, 'Geçersiz bileşenler');
    await this.db.transaction(async (m) => {
      await m.query('SELECT pg_advisory_xact_lock(6673)');
      const kit = await this.material(m, id);
      if (!kit.isKit) bad(400, 'Malzeme kit değil');
      const seen = new Set<number>();
      for (const item of items) {
        positiveId(item.componentId);
        if (seen.has(item.componentId)) bad(400, 'Tekrarlanan bileşen');
        seen.add(item.componentId);
        const child = await this.material(m, item.componentId);
        if (!child.active) bad(400, 'Pasif malzeme kit bileşeni olamaz');
        quantity(item.quantity, child.unit);
        if (item.componentId === id) bad(409, 'Malzeme ağacında döngü oluşur');
      }
      const rows = await m.query(
        `WITH RECURSIVE descendants(id) AS (SELECT unnest($1::int[]) UNION SELECT c.component_id FROM workforce.material_component c JOIN descendants d ON d.id=c.kit_id) SELECT id FROM descendants WHERE id=$2 LIMIT 1`,
        [items.map((i) => i.componentId), id],
      );
      if (rows.length) bad(409, 'Malzeme ağacında döngü oluşur');
      await m.query(
        'DELETE FROM workforce.material_component WHERE kit_id=$1',
        [id],
      );
      for (const i of items)
        await m.query(
          'INSERT INTO workforce.material_component VALUES($1,$2,$3)',
          [id, i.componentId, i.quantity],
        );
      await m.query(
        'UPDATE workforce.material SET version=version+1 WHERE id=$1',
        [id],
      );
    });
    await this.events.changed('materialComponentsChanged', id);
    return this.findMaterial(id);
  }
  async substitutes(id: number, ids: number[]) {
    if (
      !Array.isArray(ids) ||
      ids.length > 500 ||
      new Set(ids).size !== ids.length
    )
      bad(400, 'Geçersiz muadiller');
    try {
      await this.db.transaction(async (m) => {
        await m.query('SELECT pg_advisory_xact_lock(6673)');
        const original = await this.material(m, id);
        for (const other of ids) {
          positiveId(other);
          if (other === id) bad(400, 'Kendine muadil olamaz');
          const sub = await this.material(m, other);
          if (!sub.active) bad(400, 'Pasif malzeme muadil seçilemez');
          if (original.unit !== sub.unit || original.isKit || sub.isKit)
            bad(400, 'Muadiller aynı birimde, kit olmayan malzemeler olmalı');
        }
        await m.query(
          'DELETE FROM workforce.material_substitute WHERE material_id=$1',
          [id],
        );
        for (const other of ids)
          await m.query(
            'INSERT INTO workforce.material_substitute VALUES($1,$2)',
            [id, other],
          );
        await m.query(
          'UPDATE workforce.material SET version=version+1 WHERE id=$1',
          [id],
        );
      });
    } catch (e) {
      this.databaseError(e);
    }
    await this.events.changed('materialSubstitutesChanged', id);
    return this.findMaterial(id);
  }
  async remove(kind: 'warehouse' | 'material', id: number) {
    positiveId(id);
    try {
      await this.db.transaction(async (m) => {
        await m.query('SELECT pg_advisory_xact_lock(6673)');
        const rows = await m.query(
          `SELECT id FROM workforce.${kind} WHERE id=$1 FOR UPDATE`,
          [id],
        );
        if (!rows.length) bad(404, 'Kayıt bulunamadı');
        if (kind === 'material') {
          const used = await m.query(
            'SELECT 1 FROM workforce.material_component WHERE component_id=$1 LIMIT 1',
            [id],
          );
          if (used.length)
            bad(409, 'Kitte kullanılan malzeme silinemez; pasife alın');
          if (
            (await m.query(`SELECT to_regclass('workforce.stock') AS t`))[0].t
          ) {
            const stocks = await m.query(
              'SELECT 1 FROM workforce.stock WHERE material_id=$1 AND quantity>0 LIMIT 1',
              [id],
            );
            if (stocks.length)
              bad(409, 'Stoğu olan malzeme silinemez; pasife alın');
          }
        }
        await m.query(`DELETE FROM workforce.${kind} WHERE id=$1`, [id]);
      });
    } catch (e) {
      this.databaseError(e);
    }
    await this.events.changed(
      kind === 'warehouse' ? 'warehouseChanged' : 'materialChanged',
      id,
    );
    return { deleted: true };
  }
  private databaseError(e: unknown): never {
    const code =
      (e as { driverError?: { code?: string }; code?: string }).driverError
        ?.code ?? (e as { code?: string }).code;
    if (code === '23505') bad(409, 'Kod veya ekip aracı zaten kayıtlı');
    if (code === '23503')
      bad(409, 'Kayıt ilişkili verilerde kullanılıyor veya ilişki bulunamadı');
    throw e;
  }
}
