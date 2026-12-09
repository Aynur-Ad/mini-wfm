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
import { ZonesService } from '../zones/zones.service.js';
import { Team } from '../teams/entities/team.entity.js';
import { TeamZone } from '../zones/entities/team-zone.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { WorkOrdersService } from '../work-orders/work-orders.service.js';
import { WorkOrdersController } from '../work-orders/work-orders.controller.js';
import { FailureCatalogService } from '../work-orders/failure-catalog.service.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import type { GeoPolygon } from '../common/geo/polygon.js';
const square = (left = 29, bottom = 41, size = 0.01): GeoPolygon => {
  const right = Number((left + size).toFixed(6)),
    top = Number((bottom + size).toFixed(6));
  return {
    type: 'Polygon',
    coordinates: [
      [
        [left, bottom],
        [right, bottom],
        [right, top],
        [left, top],
        [left, bottom],
      ],
    ],
  };
};
describe('Ekip bölgeleri — gerçek PostGIS', () => {
  let db: PostgresTestDatabase | undefined, zones: ZonesService, teams: Team[];
  let actor: { id: number; username: string; role: AccountRole };
  const run = <T>(fn: () => Promise<T>) =>
    requestContext.run({ correlationId: 'zone-int', actor }, fn);
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    zones = new ZonesService(db.dataSource);
  });
  beforeEach(async () => {
    const admin = await db!.dataSource
      .getRepository(Account)
      .findOneByOrFail({ username: db!.initialAdmin.username });
    actor = { id: admin.id, username: admin.username, role: AccountRole.ADMIN };
    teams = await db!.dataSource
      .getRepository(Team)
      .save([{ name: 'Batı' }, { name: 'Doğu' }, { name: 'Kuzey' }]);
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });
  it('GIST indeks, tek bölge kısıtı, geometry tipi ve cascade FK migration ile oluşur', async () => {
    const runner = db!.dataSource.createQueryRunner();
    await runner.connect();
    let table;
    try {
      table = await runner.getTable('workforce.team_zone');
    } finally {
      await runner.release();
    }
    expect(table?.foreignKeys[0].onDelete).toBe('CASCADE');
    expect(
      table?.uniques.some((key) => key.columnNames.join(',') === 'team_id'),
    ).toBe(true);
    expect(
      await db!.dataSource.query(
        "SELECT indexdef FROM pg_indexes WHERE schemaname='workforce' AND indexname='IDX_team_zone_area'",
      ),
    ).toEqual([
      expect.objectContaining({
        indexdef: expect.stringContaining('USING gist'),
      }),
    ]);
  });
  it('API sırası [lng,lat] olarak saklanır; upsert aynı bölge ID ve createdAt değerini korur', async () => {
    const first = await run(() => zones.put(teams[0].id, square()));
    expect(first.area).toEqual(square());
    const [row] = await db!.dataSource.query(
      'SELECT ST_X(ST_PointN(ST_ExteriorRing(area::geometry),1)) AS lng,ST_Y(ST_PointN(ST_ExteriorRing(area::geometry),1)) AS lat,ST_SRID(area::geometry) AS srid FROM workforce.team_zone WHERE team_id=$1',
      [teams[0].id],
    );
    expect(row).toEqual({ lng: 29, lat: 41, srid: 4326 });
    const changed = await run(() => zones.put(teams[0].id, square(29.02)));
    expect(changed.id).toBe(first.id);
    expect(changed.createdAt).toEqual(first.createdAt);
    expect(await zones.list()).toHaveLength(1);
    expect(
      await db!.dataSource
        .getRepository(TeamZone)
        .findOneByOrFail({ id: first.id }),
    ).toMatchObject({ area: square(29.02) });
  });
  it('kenardan ve yalnız köşeden değen bölgeleri kabul eder', async () => {
    await run(() => zones.put(teams[0].id, square()));
    await run(() => zones.put(teams[1].id, square(29.01)));
    await run(() => zones.put(teams[2].id, square(29.02, 41.01)));
    expect(await zones.list()).toHaveLength(3);
  });
  it.each([square(29.005), square(), square(29.002, 41.002, 0.002)])(
    'örtüşen, aynı ve tamamen içerideki poligonları 409 ile reddeder: %j',
    async (area) => {
      await run(() => zones.put(teams[0].id, square()));
      await expect(
        run(() => zones.put(teams[1].id, area)),
      ).rejects.toMatchObject({
        error: {
          statusCode: 409,
          message: 'Bölge, Batı ekibinin bölgesiyle çakışıyor',
        },
      });
      expect(await zones.get(teams[1].id)).toBeNull();
    },
  );
  it('çakışan güncellemede önceki poligon değişmez', async () => {
    await run(() => zones.put(teams[0].id, square()));
    const before = await run(() => zones.put(teams[1].id, square(29.02)));
    await expect(
      run(() => zones.put(teams[1].id, square(29.005))),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    expect((await zones.get(teams[1].id))?.area).toEqual(before.area);
  });
  it('papyon poligon ve yuvarlamayla çöken halka 400 döner', async () => {
    const bowtie: GeoPolygon = {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          [29.01, 41.01],
          [29.01, 41],
          [29, 41.01],
          [29, 41],
        ],
      ],
    };
    await expect(
      run(() => zones.put(teams[0].id, bowtie)),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    await expect(
      run(() =>
        zones.put(teams[0].id, {
          type: 'Polygon',
          coordinates: [
            [
              [29, 41],
              [29.0000001, 41],
              [29.0000001, 41.0000001],
              [29, 41],
            ],
          ],
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(await zones.list()).toHaveLength(0);
  });
  it('iç noktayı ve kenarı kapsar; ortak sınırda küçük ekip ID deterministiktir', async () => {
    await run(() => zones.put(teams[0].id, square()));
    await run(() => zones.put(teams[1].id, square(29.01)));
    expect(await zones.forLocation({ lat: 41.005, lng: 29.005 })).toEqual({
      teamId: teams[0].id,
      teamName: 'Batı',
    });
    expect(await zones.forLocation({ lat: 41.005, lng: 29.01 })).toEqual({
      teamId: teams[0].id,
      teamName: 'Batı',
    });
    expect(await zones.forLocation({ lat: 41.005, lng: 29 })).toEqual({
      teamId: teams[0].id,
      teamName: 'Batı',
    });
    expect(await zones.forLocation({ lat: 41.02, lng: 29.03 })).toBeNull();
    expect(await zones.forLocation(null)).toBeNull();
  });
  it('delik içi bölge dışıdır; deliği dolduran ayrı bölge çakışma oluşturmaz', async () => {
    const outer = square();
    outer.coordinates.push(square(29.002, 41.002, 0.004).coordinates[0]);
    await run(() => zones.put(teams[0].id, outer));
    expect(await zones.forLocation({ lat: 41.004, lng: 29.004 })).toBeNull();
    await run(() => zones.put(teams[1].id, square(29.003, 41.003, 0.002)));
    expect(await zones.forLocation({ lat: 41.004, lng: 29.004 })).toEqual({
      teamId: teams[1].id,
      teamName: 'Doğu',
    });
  });
  it('eşzamanlı örtüşen iki kayıttan yalnız biri tamamlanır', async () => {
    const results = await Promise.allSettled([
      run(() => zones.put(teams[0].id, square())),
      run(() => zones.put(teams[1].id, square(29.005))),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find(
      (r) => r.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(failed.reason).toMatchObject({ error: { statusCode: 409 } });
    expect(await zones.list()).toHaveLength(1);
  });
  it('ekip silindiğinde bölge CASCADE ile silinir; bölge silmek ekibi korur', async () => {
    await run(() => zones.put(teams[0].id, square()));
    await db!.dataSource.getRepository(Team).delete(teams[0].id);
    expect(await zones.list()).toHaveLength(0);
    await run(() => zones.put(teams[1].id, square()));
    await run(() => zones.remove(teams[1].id));
    await run(() => zones.remove(teams[1].id));
    expect(
      await db!.dataSource.getRepository(Team).findOneBy({ id: teams[1].id }),
    ).not.toBeNull();
    expect(await zones.get(teams[1].id)).toBeNull();
  });
  it('iş emri detayına zone ekler; konum güncellendiğinde bölge değişir, otomatik atama yapmaz', async () => {
    await run(() => zones.put(teams[0].id, square()));
    await run(() => zones.put(teams[1].id, square(29.01)));
    const orders = new WorkOrdersService(
      db!.dataSource.getRepository(WorkOrder),
    );
    const controller = new WorkOrdersController(
      orders,
      new FailureCatalogService(db!.dataSource),
      zones,
    );
    const order = await run(() =>
      orders.create({
        title: 'Bölge testi',
        dueAt: '2099-01-01T12:00:00Z',
        location: { lat: 41.005, lng: 29.005 },
      }),
    );
    expect(await controller.findOne(order.id)).toMatchObject({
      teamId: null,
      zone: { teamId: teams[0].id, teamName: 'Batı' },
    });
    await run(() =>
      orders.update(order.id, {
        id: order.id,
        version: order.version,
        location: { lat: 41.005, lng: 29.015 },
      }),
    );
    expect(await controller.findOne(order.id)).toMatchObject({
      teamId: null,
      zone: { teamId: teams[1].id, teamName: 'Doğu' },
    });
    await run(() => zones.remove(teams[1].id));
    expect(await controller.findOne(order.id)).toMatchObject({ zone: null });
  });
});
