import { beforeAll, afterAll, it, expect } from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { DefinitionsService } from '../inventory/definitions.service.js';
import { InventoryEventsPublisher } from '../inventory/inventory-events.publisher.js';
import { StockService } from '../inventory/stock.service.js';
import { seedInventory } from '../inventory/seed-inventory.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
let db: PostgresTestDatabase;
let s: StockService;
let seed: Awaited<ReturnType<typeof seedInventory>>;
const run = <T>(f: () => T) =>
  requestContext.run(
    {
      correlationId: 'stock-int',
      actor: { id: 1, username: 'admin', role: AccountRole.ADMIN },
    },
    f,
  );
beforeAll(async () => {
  db = await startPostgresTestDatabase();
  const e = new InventoryEventsPublisher();
  s = new StockService(
    db.dataSource,
    new DefinitionsService(db.dataSource, e),
    e,
  );
  seed = await seedInventory(db.dataSource);
}, 180000);
afterAll(async () => {
  await db?.stop();
});
it('sequential examples, invariant and 20 truly concurrent conditional updates', async () => {
  const a = seed.warehouses['ARAC-1'],
    c = seed.warehouses.MERKEZ,
    m = seed.materials['KNK-01'];
  await run(() => s.move('IN', { warehouseId: a, materialId: m, quantity: 5 }));
  await run(() =>
    s.move('IN', { warehouseId: c, materialId: m, quantity: 100 }),
  );
  await run(() =>
    s.move('OUT', { warehouseId: a, materialId: m, quantity: 3, note: 'Test' }),
  );
  await expect(
    run(() =>
      s.move('OUT', {
        warehouseId: a,
        materialId: m,
        quantity: 3,
        note: 'Test',
      }),
    ),
  ).rejects.toMatchObject({
    message: "Yetersiz stok: ARAC-1'de 2 adet KNK-01 var, 3 istendi",
  });
  await run(() =>
    s.move('TRANSFER', {
      fromWarehouseId: c,
      toWarehouseId: a,
      materialId: m,
      quantity: 10,
    }),
  );
  expect((await s.stock(c)).data[0].quantity).toBe(90);
  expect((await s.stock(a)).data[0].quantity).toBe(12);
  await expect(
    run(() =>
      s.move('TRANSFER', {
        fromWarehouseId: a,
        toWarehouseId: a,
        materialId: m,
        quantity: 1,
      }),
    ),
  ).rejects.toThrow();
  await run(() =>
    s.move('OUT', {
      warehouseId: a,
      materialId: m,
      quantity: 7,
      note: 'Prepare 5',
    }),
  );
  const outcomes = await Promise.allSettled(
    Array.from({ length: 20 }, () =>
      run(() =>
        s.move('OUT', {
          warehouseId: a,
          materialId: m,
          quantity: 1,
          note: 'Parallel',
        }),
      ),
    ),
  );
  expect(outcomes.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
  const failures = outcomes.filter((r) => r.status === 'rejected');
  expect(failures).toHaveLength(15);
  for (const f of failures)
    if (f.status === 'rejected')
      expect(f.reason.getError().statusCode).toBe(409);
  expect((await s.stock(a)).data[0].quantity).toBe(0);
  const [count] = await db.dataSource.query(
    `SELECT count(*)::int n FROM workforce.stock_movement WHERE note='Parallel'`,
  );
  expect(count.n).toBe(5);
  const balances = await db.dataSource.query(
    `SELECT s.quantity::float current,COALESCE(sum(CASE WHEN v.to_warehouse_id=s.warehouse_id THEN v.quantity ELSE -v.quantity END),0)::float balance FROM workforce.stock s LEFT JOIN workforce.stock_movement v ON v.material_id=s.material_id AND (v.to_warehouse_id=s.warehouse_id OR v.from_warehouse_id=s.warehouse_id) GROUP BY s.warehouse_id,s.material_id,s.quantity`,
  );
  for (const b of balances) expect(b.current).toBe(b.balance);
});
