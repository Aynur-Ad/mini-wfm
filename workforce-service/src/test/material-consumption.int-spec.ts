import { beforeAll, afterAll, it, expect } from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { DefinitionsService } from '../inventory/definitions.service.js';
import { InventoryEventsPublisher } from '../inventory/inventory-events.publisher.js';
import { StockService } from '../inventory/stock.service.js';
import { WorkOrderMaterialsService } from '../inventory/work-order-materials.service.js';
import { seedInventory } from '../inventory/seed-inventory.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
let db: PostgresTestDatabase;
beforeAll(async () => {
  db = await startPostgresTestDatabase();
}, 180000);
afterAll(async () => {
  await db?.stop();
});
it('one missing leaf rolls back every decrement; success has three movements', async () => {
  const seed = await seedInventory(db.dataSource),
    e = new InventoryEventsPublisher(),
    d = new DefinitionsService(db.dataSource, e),
    stock = new StockService(db.dataSource, d, e),
    s = new WorkOrderMaterialsService(db.dataSource, d, stock, e),
    w = seed.warehouses['ARAC-1'],
    m = seed.materials;
  await requestContext.run(
    {
      correlationId: 'consume-int',
      actor: { id: 1, username: 'admin', role: AccountRole.ADMIN },
    },
    async () => {
      const [order] = await db.dataSource.query(
        `INSERT INTO workforce.work_order(code,title,status,priority,due_at,team_id,created_by_id) VALUES('IE-12','Kit testi','ASSIGNED','MEDIUM','2099-01-01',$1,1) RETURNING id`,
        [seed.teamId],
      );
      for (const [code, quantity] of [
        ['KNK-01', 12],
        ['EK-01', 1],
        ['FBR-01', 100],
      ] as const)
        await stock.move('IN', {
          warehouseId: w,
          materialId: m[code],
          quantity,
        });
      await expect(
        s.consume(order.id, { materialId: m['KIT-FBR'], quantity: 1 }),
      ).rejects.toThrow('Yetersiz stok');
      const before = await stock.stock(w);
      expect(
        before.data
          .map((r: { quantity: number }) => r.quantity)
          .sort((a: number, b: number) => a - b),
      ).toEqual([1, 12, 100]);
      expect((await stock.movements({ type: 'CONSUME' })).total).toBe(0);
      await stock.move('IN', {
        warehouseId: w,
        materialId: m['EK-01'],
        quantity: 2,
      });
      await s.consume(order.id, { materialId: m['KIT-FBR'], quantity: 1 });
      expect(
        (await stock.stock(w)).data
          .map((r: { quantity: number }) => r.quantity)
          .sort((a: number, b: number) => a - b),
      ).toEqual([1, 4, 50]);
      expect((await stock.movements({ type: 'CONSUME' })).total).toBe(3);
    },
  );
});

it('only one editor can replace a plan at the same version', async () => {
  const seed = await seedInventory(db.dataSource);
  const events = new InventoryEventsPublisher();
  const definitions = new DefinitionsService(db.dataSource, events);
  const service = new WorkOrderMaterialsService(
    db.dataSource,
    definitions,
    new StockService(db.dataSource, definitions, events),
    events,
  );
  await requestContext.run(
    {
      correlationId: 'plan-int',
      actor: { id: 1, username: 'admin', role: AccountRole.ADMIN },
    },
    async () => {
      const [order] = await db.dataSource.query(
        `INSERT INTO workforce.work_order(code,title,status,priority,due_at,created_by_id)
         VALUES('IE-PLAN-1','Plan testi','OPEN','MEDIUM','2099-01-01',1) RETURNING id`,
      );
      const original = await service.plan(order.id);
      expect(original).toEqual({ version: 1, items: [] });
      const attempts = await Promise.allSettled(
        [2, 3].map((quantity) =>
          service.save(
            order.id,
            [{ materialId: seed.materials['KNK-01'], quantity }],
            original.version,
          ),
        ),
      );
      const success = attempts.filter(
        (result) => result.status === 'fulfilled',
      );
      expect(success).toHaveLength(1);
      const failed = attempts.find((result) => result.status === 'rejected');
      expect(failed?.reason.getError()).toMatchObject({ statusCode: 409 });
      const current = await service.plan(order.id);
      expect(current).toEqual({ version: 2, items: success[0].value });
      expect(current.items).toHaveLength(1);
      await service.save(order.id, [], current.version);
      expect(await service.plan(order.id)).toEqual({ version: 3, items: [] });
    },
  );
});
