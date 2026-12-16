import { beforeAll, afterAll, it, expect } from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { DefinitionsService } from '../inventory/definitions.service.js';
import { InventoryEventsPublisher } from '../inventory/inventory-events.publisher.js';
import { seedInventory } from '../inventory/seed-inventory.js';
let db: PostgresTestDatabase;
let service: DefinitionsService;
beforeAll(async () => {
  db = await startPostgresTestDatabase();
  service = new DefinitionsService(
    db.dataSource,
    new InventoryEventsPublisher(),
  );
}, 180000);
afterAll(async () => {
  await db?.stop();
});
it('plan examples, recursive cycle and repeated demo seed', async () => {
  const a = await seedInventory(db.dataSource),
    m = a.materials;
  await expect(
    service.components(m['KIT-KNK'], [
      { componentId: m['KNK-01'], quantity: 2.5 },
    ]),
  ).rejects.toThrow();
  await expect(
    service.components(m['KIT-FBR'], [
      { componentId: m['KIT-FBR'], quantity: 1 },
    ]),
  ).rejects.toThrow();
  await expect(
    service.components(m['KIT-KNK'], [
      { componentId: m['KIT-FBR'], quantity: 1 },
    ]),
  ).rejects.toThrow();
  await expect(
    service.warehouse({
      code: 'ARAC-2',
      name: 'İkinci araç',
      type: 'VEHICLE',
      teamId: a.teamId,
    }),
  ).rejects.toThrow();
  await service.components(m['KIT-FBR'], [
    { componentId: m['FBR-01'], quantity: 12.5 },
  ]);
  expect(
    (await service.findMaterial(m['KIT-FBR'])).components[0].quantity,
  ).toBe(12.5);
  await expect(service.remove('material', m['KNK-01'])).rejects.toThrow();
  await seedInventory(db.dataSource);
  expect((await service.list('warehouses')).total).toBe(4);
});
