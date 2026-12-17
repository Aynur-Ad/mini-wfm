import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { DefinitionsService } from './definitions.service.js';
import { StockService } from './stock.service.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
import { bad, positiveId, quantity } from './rules.js';
import { explodeKit } from './calc/explode-kit.js';
import type { Component } from './calc/explode-kit.js';
@Injectable()
export class WorkOrderMaterialsService {
  constructor(
    private readonly db: DataSource,
    private readonly definitions: DefinitionsService,
    private readonly stocks: StockService,
    private readonly events: InventoryEventsPublisher,
  ) {}
  async order(m: EntityManager, id: number) {
    positiveId(id);
    const [order] = await m.query(
      'SELECT id,status,team_id AS "teamId" FROM workforce.work_order WHERE id=$1 FOR UPDATE',
      [id],
    );
    if (!order) bad(404, 'İş emri bulunamadı');
    return order as { id: number; status: string; teamId: number | null };
  }
  // A single statement keeps the version and rows on the same snapshot,
  // including the first edit of an empty plan.
  async plan(id: number, manager: EntityManager = this.db.manager) {
    positiveId(id);
    const [plan] = await manager.query<{ version: number; items: unknown[] }[]>(
      `SELECT o.material_version AS version,
              COALESCE(jsonb_agg(jsonb_build_object(
                'materialId', m.id, 'code', m.code, 'name', m.name,
                'unit', m.unit, 'isKit', m.is_kit, 'quantity', p.quantity
              ) ORDER BY m.code) FILTER (WHERE m.id IS NOT NULL), '[]'::jsonb) AS items
       FROM workforce.work_order o
       LEFT JOIN workforce.work_order_material p ON p.work_order_id = o.id
       LEFT JOIN workforce.material m ON m.id = p.material_id
       WHERE o.id = $1 GROUP BY o.id, o.material_version`,
      [id],
    );
    if (!plan) bad(404, 'İş emri bulunamadı');
    return plan;
  }
  async list(id: number) {
    return (await this.plan(id)).items;
  }
  async save(
    id: number,
    items: { materialId: number; quantity: number }[],
    version: number,
  ) {
    if (!Number.isSafeInteger(version) || version < 1)
      bad(400, 'Geçersiz malzeme planı sürümü');
    this.stocks.actor();
    if (!Array.isArray(items) || items.length > 500) bad(400, 'Geçersiz plan');
    const saved = await this.db.transaction(async (m) => {
      const order = await this.order(m, id);
      if (!['OPEN', 'ASSIGNED', 'IN_PROGRESS'].includes(order.status))
        bad(409, 'Kapalı iş emrinin malzeme planı değiştirilemez');
      const [, affected] = await m.query(
        'UPDATE workforce.work_order SET material_version=material_version+1 WHERE id=$1 AND material_version=$2 RETURNING id',
        [id, version],
      );
      if (affected !== 1)
        bad(409, 'Malzeme planı değişti. Güncel planı yükleyip tekrar deneyin.');
      const seen = new Set<number>();
      for (const i of items) {
        const material = await this.definitions.material(m, i.materialId);
        if (seen.has(i.materialId) || !material.active)
          bad(400, 'Pasif veya tekrarlanan malzeme');
        seen.add(i.materialId);
        quantity(i.quantity, material.unit);
      }
      await m.query(
        'DELETE FROM workforce.work_order_material WHERE work_order_id=$1',
        [id],
      );
      for (const i of items)
        await m.query(
          'INSERT INTO workforce.work_order_material VALUES($1,$2,$3)',
          [id, i.materialId, i.quantity],
        );
      return (await this.plan(id, m)).items;
    });
    await this.events.changed('workOrderMaterialsChanged', id);
    return saved;
  }
  async expanded(m: EntityManager, id: number, amount: number) {
    const root = await this.definitions.material(m, id);
    if (!root.active) bad(409, 'Pasif malzeme veya kit kullanılamaz');
    quantity(amount, root.unit);
    const rows = await m.query<
      { kitId: number; componentId: number | null; quantity: number | null }[]
    >(
      `WITH RECURSIVE subtree(id) AS (SELECT $1::int UNION SELECT c.component_id FROM workforce.material_component c JOIN subtree s ON c.kit_id=s.id) SELECT s.id AS "kitId",c.component_id AS "componentId",c.quantity::float AS quantity FROM subtree s JOIN workforce.material a ON a.id=s.id LEFT JOIN workforce.material_component c ON c.kit_id=s.id WHERE a.is_kit`,
      [id],
    );
    const map = new Map<number, Component[]>();
    for (const r of rows) {
      if (!map.has(r.kitId)) map.set(r.kitId, []);
      if (r.componentId !== null)
        map
          .get(r.kitId)!
          .push({ componentId: r.componentId, quantity: r.quantity! });
    }
    try {
      return explodeKit(id, amount, map);
    } catch (e) {
      bad(409, e instanceof Error ? e.message : 'Kit açılamadı');
    }
  }
  async consume(id: number, d: { materialId: number; quantity: number }) {
    const actor = this.stocks.actor();
    let warehouseId = 0;
    const result = await this.db.transaction(async (m) => {
      const order = await this.order(m, id);
      if (!['ASSIGNED', 'IN_PROGRESS'].includes(order.status) || !order.teamId)
        bad(409, 'İş emri atanmış veya devam ediyor olmalı');
      const [vehicle] = await m.query(
        `SELECT id FROM workforce.warehouse WHERE type='VEHICLE' AND team_id=$1 AND active`,
        [order.teamId],
      );
      if (!vehicle) bad(409, 'Ekibin aktif araç deposu yok');
      warehouseId = vehicle.id;
      await m.query('SELECT pg_advisory_xact_lock(6673)');
      const leaves = await this.expanded(m, d.materialId, d.quantity);
      for (const leaf of leaves) {
        const material = await this.definitions.material(m, leaf.materialId);
        if (!material.active) bad(409, 'Pasif kit bileşeni kullanılamaz');
        quantity(leaf.quantity, material.unit);
        await this.stocks.decrease(
          m,
          warehouseId,
          leaf.materialId,
          leaf.quantity,
          true,
        );
        await m.query(
          `INSERT INTO workforce.stock_movement(type,material_id,from_warehouse_id,quantity,work_order_id,actor_id) VALUES('CONSUME',$1,$2,$3,$4,$5)`,
          [leaf.materialId, warehouseId, leaf.quantity, id, actor],
        );
      }
      return { consumed: leaves };
    });
    await this.events.changed('stockChanged', warehouseId);
    return result;
  }
}
