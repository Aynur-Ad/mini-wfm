import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { WorkOrdersService } from '../work-orders/work-orders.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';

describe('İş emri konumu — gerçek PostGIS', () => {
  let db: PostgresTestDatabase | undefined;
  let service: WorkOrdersService;
  let actor: { id: number; username: string; role: AccountRole };
  const create = (extra: object = {}) =>
    requestContext.run({ correlationId: 'location-test', actor }, () =>
      service.create({
        title: 'Taksim bakım',
        dueAt: '2099-01-01T12:00:00Z',
        ...extra,
      }),
    );
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    service = new WorkOrdersService(db.dataSource.getRepository(WorkOrder));
  });
  beforeEach(async () => {
    const account = await db!.dataSource
      .getRepository(Account)
      .findOneByOrFail({ username: db!.initialAdmin.username });
    actor = { id: account.id, username: account.username, role: account.role };
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });

  it('ham SQL INSERT, ORM okuması, liste ve PATCH aynı koordinatı taşır', async () => {
    const location = { lat: 41.037, lng: 28.9857 };
    const order = await create({ location, address: 'Taksim' });
    expect(order).toMatchObject({ location, address: 'Taksim' });
    expect(await service.findOne(order.id)).toMatchObject({ location });
    expect((await service.findAll()).data[0]).toMatchObject({ location });
    const rows = await db!.dataSource.query(
      'SELECT ST_AsText(location::geometry) AS point FROM workforce.work_order WHERE id=$1',
      [order.id],
    );
    expect(rows[0].point).toBe('POINT(28.9857 41.037)');
    const updated = await service.update(order.id, {
      id: order.id,
      version: 1,
      location: { lat: 41.12345678, lng: 29 },
    });
    expect(updated).toMatchObject({
      location: { lat: 41.123457, lng: 29 },
      address: 'Taksim',
      version: 2,
    });
    await expect(
      service.update(order.id, { id: order.id, version: 1, location: null }),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    expect(
      await service.update(order.id, {
        id: order.id,
        version: 2,
        location: null,
        address: null,
      }),
    ).toMatchObject({ location: null, address: null, version: 3 });
  });

  it('konum gönderilmeyen eski istemci çalışır; başlık PATCH konumu korur', async () => {
    const empty = await create();
    expect(empty).toMatchObject({ location: null, address: null });
    const order = await create({ location: { lat: 42.2, lng: 44.9 } });
    expect(
      await service.update(order.id, {
        id: order.id,
        version: 1,
        title: 'Yeni başlık',
      }),
    ).toMatchObject({ location: { lat: 42.2, lng: 44.9 } });
  });

  it('konum migration geri/ileri çalışırken mevcut iş emirleri ve katalog korunur', async () => {
    const order = await create({ reasonCode: 'ARZ-01' });
    const catalog = await db!.dataSource.query(
      'SELECT count(*)::int AS count FROM workforce.work_order_reasons',
    );
    await db!.dataSource.undoLastMigration();
    expect(
      await db!.dataSource.query(
        'SELECT id,reason_code FROM workforce.work_order WHERE id=$1',
        [order.id],
      ),
    ).toEqual([{ id: order.id, reason_code: 'ARZ-01' }]);
    await db!.dataSource.runMigrations();
    expect(await service.findOne(order.id)).toMatchObject({
      reasonCode: 'ARZ-01',
      location: null,
      address: null,
    });
    expect(
      await db!.dataSource.query(
        'SELECT count(*)::int AS count FROM workforce.work_order_reasons',
      ),
    ).toEqual(catalog);
    const indexes = await db!.dataSource.query(
      "SELECT indexdef FROM pg_indexes WHERE schemaname='workforce' AND indexname='IDX_work_order_location'",
    );
    expect(indexes[0].indexdef).toContain('USING gist (location)');
  });
});
