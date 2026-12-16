import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
export interface InventoryEvent {
  kind: string;
  key: string;
  version: number;
  data: Record<string, unknown>;
}
@Injectable()
export class GraphExportService {
  constructor(private readonly db: DataSource) {}
  async snapshot(
    m: EntityManager,
    kind: string,
    id: number,
  ): Promise<InventoryEvent[]> {
    if (kind.startsWith('warehouse')) {
      const [w] = await m.query(
        `SELECT w.id,w.code,w.name,w.type,w.active,w.team_id AS "teamId",t.name AS "teamName",w.version FROM workforce.warehouse w LEFT JOIN workforce.team t ON t.id=w.team_id WHERE w.id=$1`,
        [id],
      );
      const links = await m.query(
        `SELECT to_warehouse_id AS id,transfer_hours::float AS hours FROM workforce.warehouse_link WHERE from_warehouse_id=$1 ORDER BY to_warehouse_id`,
        [id],
      );
      return [
        {
          kind,
          key: 'warehouse:' + id,
          version: w?.version ?? Number.MAX_SAFE_INTEGER,
          data: w ? { ...w, links } : { id, deleted: true },
        },
      ];
    }
    if (kind.startsWith('material')) {
      const [mat] = await m.query(
        `SELECT id,code,name,unit,is_kit AS "isKit",active,version FROM workforce.material WHERE id=$1`,
        [id],
      );
      const components = await m.query(
        `SELECT component_id AS id,quantity::float AS qty FROM workforce.material_component WHERE kit_id=$1 ORDER BY component_id`,
        [id],
      );
      const substitutes = await m.query(
        `SELECT substitute_id AS id FROM workforce.material_substitute WHERE material_id=$1 ORDER BY substitute_id`,
        [id],
      );
      return [
        {
          kind,
          key: 'material:' + id,
          version: mat?.version ?? Number.MAX_SAFE_INTEGER,
          data: mat
            ? { ...mat, components, substitutes }
            : { id, deleted: true },
        },
      ];
    }
    if (kind === 'stockChanged') {
      const rows = await m.query(
        `SELECT warehouse_id AS "warehouseId",material_id AS "materialId",quantity::float AS qty,version FROM workforce.stock WHERE warehouse_id=$1 ORDER BY material_id`,
        [id],
      );
      return rows.map(
        (s: { warehouseId: number; materialId: number; version: number }) => ({
          kind,
          key: 'stock:' + s.warehouseId + ':' + s.materialId,
          version: s.version,
          data: s,
        }),
      );
    }
    const [o] = await m.query(
      `SELECT id,code,status,material_version AS version FROM workforce.work_order WHERE id=$1`,
      [id],
    );
    const materials = await m.query(
      `SELECT material_id AS id,quantity::float AS qty FROM workforce.work_order_material WHERE work_order_id=$1 ORDER BY material_id`,
      [id],
    );
    return [
      {
        kind: 'workOrderMaterialsChanged',
        key: 'order:' + id,
        version: o?.version ?? Number.MAX_SAFE_INTEGER,
        data: o ? { ...o, materials } : { id, deleted: true },
      },
    ];
  }
  async one(kind: string, id: number) {
    return this.db.transaction('REPEATABLE READ', (m) =>
      this.snapshot(m, kind, id),
    );
  }
  async all() {
    return this.db.transaction('REPEATABLE READ', async (m) => {
      const events: InventoryEvent[] = [];
      for (const [table, kind] of [
        ['warehouse', 'warehouseChanged'],
        ['material', 'materialChanged'],
        ['work_order', 'workOrderMaterialsChanged'],
      ] as const) {
        for (const row of await m.query(
          `SELECT id FROM workforce.${table} ORDER BY id`,
        ))
          events.push(...(await this.snapshot(m, kind, row.id)));
      }
      const warehouses = await m.query(
        'SELECT DISTINCT warehouse_id AS id FROM workforce.stock ORDER BY warehouse_id',
      );
      for (const row of warehouses)
        events.push(...(await this.snapshot(m, 'stockChanged', row.id)));
      return events;
    });
  }
}
