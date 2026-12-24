import { relocateDemo } from '../seed/relocate-demo.js';
import { randomLocation } from '../seed/demo-data.js';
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
import { seedDemo } from '../seed/demo-seeder.js';
import { DEMO_TITLE_PREFIX, ISTANBUL_CENTERS } from '../seed/demo-data.js';
import { Team } from '../teams/entities/team.entity.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { WorkOrderStatusHistory } from '../work-orders/entities/work-order-status-history.entity.js';
import { WorkOrderStatus } from '../work-orders/work-order.enums.js';

describe('MWFM-47 — gerçek PostGIS demo seed', () => {
  let db: PostgresTestDatabase | undefined;
  let actorId: number;
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
  });
  beforeEach(async () => {
    const rows = await db!.dataSource.query<{ id: number }[]>(
      'SELECT id FROM workforce.account ORDER BY id LIMIT 1',
    );
    actorId = rows[0].id;
    await db!.dataSource
      .getRepository(Team)
      .insert([{ name: 'Test A' }, { name: 'Test B' }]);
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });

  async function manualOrder() {
    const result = await db!.dataSource.getRepository(WorkOrder).insert({
      code: 'IE-2026-00001',
      title: `${DEMO_TITLE_PREFIX}elle girilen iş`,
      createdById: actorId,
      dueAt: new Date('2099-01-01T00:00:00Z'),
    });
    const id = result.identifiers[0].id as number;
    await db!.dataSource.getRepository(WorkOrderStatusHistory).insert({
      workOrderId: id,
      toStatus: WorkOrderStatus.OPEN,
      changedById: actorId,
    });
    return id;
  }

  it('sadece eski demo konumlarını taşır ve ikinci çalıştırmada değişiklik yapmaz', async () => {
    const dbSource = db!.dataSource;
    const manualId = await manualOrder();
    await seedDemo(dbSource, { count: 3, reset: false });
    await dbSource.query(
      'UPDATE workforce.work_order SET location=ST_SetSRID(ST_MakePoint(29,40.9),4326)::geography',
    );
    expect(await relocateDemo(dbSource)).toBe(3);
    expect(await relocateDemo(dbSource)).toBe(0);
    const [manual] = await dbSource.query(
      'SELECT ST_X(location::geometry) AS lng FROM workforce.work_order WHERE id=$1',
      [manualId],
    );
    expect(manual.lng).toBe(29);
    expect(await dbSource.getRepository(WorkOrderStatusHistory).count()).toBe(
      4,
    );
  });

  it('her merkezde sınırdaki konumlar PostGIS WGS84 elipsoidinde de 3 km içinde kalır', async () => {
    const points = ISTANBUL_CENTERS.flatMap((center) =>
      Array.from({ length: 72 }, (_, i) => {
        let calls = 0;
        const point = randomLocation(center, () =>
          calls++ === 0 ? i / 72 : 1,
        );
        return {
          lat: point.lat,
          lng: point.lng,
          centerLat: center.lat,
          centerLng: center.lng,
        };
      }),
    );
    const [result] = await db!.dataSource.query(
      `SELECT count(*) FILTER(WHERE NOT ST_DWithin(
      ST_SetSRID(ST_MakePoint(p.lng,p.lat),4326)::geography,
      ST_SetSRID(ST_MakePoint(p."centerLng",p."centerLat"),4326)::geography,3000))::int AS invalid
      FROM jsonb_to_recordset($1::jsonb) AS p(lat float8,lng float8,"centerLat" float8,"centerLng" float8)`,
      [JSON.stringify(points)],
    );
    expect(result.invalid).toBe(0);
  });

  it('2000 kaydı 4 grupta, gerçek geography ve her iş için geçmiş ile ekler', async () => {
    const result = await seedDemo(db!.dataSource, {
      count: 2000,
      reset: false,
    });
    expect(result).toMatchObject({ inserted: 2000, deleted: 0, batches: 4 });
    console.info(`MWFM-47: 2000 iş emri, ${result.elapsedMs} ms`);
    const [stats] = await db!.dataSource.query(
      `SELECT count(*)::int AS count, count(DISTINCT code)::int AS codes,
       count(DISTINCT priority)::int AS priorities, count(DISTINCT status)::int AS statuses,
       count(DISTINCT team_id)::int AS teams,
       count(*) FILTER (WHERE status IN ('OPEN','ASSIGNED','IN_PROGRESS') AND due_at<now())::int AS overdue
       FROM workforce.work_order`,
    );
    expect(stats).toMatchObject({
      count: 2000,
      codes: 2000,
      priorities: 4,
      statuses: 5,
      teams: 2,
    });
    expect(stats.overdue).toBeGreaterThan(0);
    const [spatial] = await db!.dataSource.query(
      `SELECT count(*)::int AS invalid FROM workforce.work_order w
       WHERE location IS NULL OR ST_SRID(location::geometry)<>4326 OR NOT EXISTS (
         SELECT 1 FROM jsonb_to_recordset($1::jsonb) AS c(lat float8,lng float8)
         WHERE ST_DWithin(w.location,ST_SetSRID(ST_MakePoint(c.lng,c.lat),4326)::geography,3000))`,
      [JSON.stringify(ISTANBUL_CENTERS)],
    );
    expect(spatial.invalid).toBe(0);
    expect(
      await db!.dataSource.getRepository(WorkOrderStatusHistory).count(),
    ).toBe(2000);
    const [next] = await db!.dataSource.query(
      `SELECT nextval(pg_get_serial_sequence('workforce.work_order','id'))::int AS id`,
    );
    expect(next.id).toBeGreaterThan(2000);
  });

  it('eklemeyi tekrarlayabilir; reset elle girilen aynı önekli başlığı ve geçmişini korur', async () => {
    const id = await manualOrder();
    const before = await db!.dataSource
      .getRepository(WorkOrder)
      .findOneByOrFail({ id });
    await seedDemo(db!.dataSource, { count: 501, reset: false });
    await seedDemo(db!.dataSource, { count: 3, reset: false });
    const result = await seedDemo(db!.dataSource, { count: 17, reset: true });
    expect(result).toMatchObject({ inserted: 17, deleted: 504, batches: 1 });
    expect(await db!.dataSource.getRepository(WorkOrder).count()).toBe(18);
    expect(
      await db!.dataSource.getRepository(WorkOrder).findOneByOrFail({ id }),
    ).toEqual(before);
    expect(
      await db!.dataSource
        .getRepository(WorkOrderStatusHistory)
        .countBy({ workOrderId: id }),
    ).toBe(1);
    expect(
      await db!.dataSource.getRepository(WorkOrderStatusHistory).count(),
    ).toBe(18);
  });

  it('demo koduna benzeyen manuel işi ve geçmişini korur', async () => {
    const id = await manualOrder();
    const source = db!.dataSource;
    await source.getRepository(WorkOrder).update(id, { code: 'D47-2026-99999' });
    await seedDemo(source, { count: 2, reset: false });
    const result = await seedDemo(source, { count: 1, reset: true });
    expect(result.deleted).toBe(2);
    expect(await source.getRepository(WorkOrder).countBy({ id })).toBe(1);
    expect(
      await source.getRepository(WorkOrderStatusHistory).countBy({ workOrderId: id }),
    ).toBe(1);
  });

  it('ikinci grup başarısızsa reset ve ilk grup dahil bütün değişiklikleri geri alır', async () => {
    await manualOrder();
    await seedDemo(db!.dataSource, { count: 5, reset: false });
    const before = await db!.dataSource
      .getRepository(WorkOrder)
      .find({ order: { id: 'ASC' } });
    await db!.dataSource.query(
      `ALTER TABLE workforce.work_order ADD CONSTRAINT test_demo_batch CHECK (title NOT LIKE '% 501')`,
    );
    try {
      await expect(
        seedDemo(db!.dataSource, { count: 501, reset: true }),
      ).rejects.toThrow();
      expect(
        await db!.dataSource
          .getRepository(WorkOrder)
          .find({ order: { id: 'ASC' } }),
      ).toEqual(before);
      expect(
        await db!.dataSource.getRepository(WorkOrderStatusHistory).count(),
      ).toBe(6);
    } finally {
      await db!.dataSource.query(
        'ALTER TABLE workforce.work_order DROP CONSTRAINT test_demo_batch',
      );
    }
  });
});
