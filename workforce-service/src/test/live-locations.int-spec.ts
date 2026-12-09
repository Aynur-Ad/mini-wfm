import type { DataSource } from 'typeorm';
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
import { LiveService } from '../live/live.service.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
describe('MWFM-55 — real PostGIS locations', () => {
  let db: PostgresTestDatabase | undefined,
    live: LiveService,
    users: WorkforceUser[],
    teams: Team[],
    orderId: number;
  const run = <T>(fn: () => Promise<T>) =>
    requestContext.run(
      {
        correlationId: 'live-int',
        actor: { id: 1, username: 'admin', role: AccountRole.ADMIN },
      },
      fn,
    );
  const record = (index: number, lat: number, minutes = 1) =>
    run(() =>
      live.record(users[index].id, {
        lat,
        lng: 29,
        recordedAt: new Date(Date.now() - minutes * 60000).toISOString(),
      }),
    );
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    live = new LiveService(db.dataSource);
  });
  beforeEach(async () => {
    teams = await db!.dataSource
      .getRepository(Team)
      .save([{ name: 'Batı' }, { name: 'Doğu' }]);
    users = await db!.dataSource.getRepository(WorkforceUser).save(
      ['Ayşe', 'Mehmet', 'Zeynep', 'Ali'].map((firstName, index) => ({
        firstName,
        lastName: 'Test',
        registrationNumber: `LIVE-${index}`,
        teamId: teams[index % 2].id,
      })),
    );
    const [order] = await db!.dataSource.query(
      `INSERT INTO workforce.work_order (code,title,priority,status,due_at,created_by_id,location) VALUES ('IE-LIVE-55','Yakınlık testi','MEDIUM','OPEN',now()+interval '1 day',1,ST_SetSRID(ST_MakePoint(29,41),4326)::geography) RETURNING id`,
    );
    orderId = order.id;
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });
  it('matches plan: Ayşe ~1200m, Mehmet ~4900m; Zeynep outside, Ali offline', async () => {
    await record(0, 41.010792);
    await record(1, 41.044067, 2);
    await record(2, 41.045865);
    await record(3, 41.001, 8);
    const result = await run(() => live.nearby(orderId));
    expect(result.map((x) => x.firstName)).toEqual(['Ayşe', 'Mehmet']);
    expect(result[0].distanceM).toBeGreaterThan(1190);
    expect(result[0].distanceM).toBeLessThan(1210);
    expect(result[1].distanceM).toBeGreaterThan(4890);
    expect(result[1].distanceM).toBeLessThan(4910);
    expect(result[0].location).toEqual({ lat: 41.010792, lng: 29 });
    expect((await run(() => live.locations())).map((x) => x.firstName)).toEqual(
      ['Ayşe', 'Mehmet', 'Zeynep'],
    );
  });
  it('100 concurrent samples keep one row and the newest timestamp/location', async () => {
    const base = Date.now() - 120000;
    await Promise.all(
      Array.from({ length: 100 }, (_, i) =>
        run(() =>
          live.record(users[0].id, {
            lat: 41 + i / 1000000,
            lng: 29,
            recordedAt: new Date(base + i * 1000).toISOString(),
          }),
        ),
      ),
    );
    const rows = await db!.dataSource.query(
      'SELECT recorded_at,ST_X(location::geometry) AS lng,ST_Y(location::geometry) AS lat FROM workforce.workforce_user_location WHERE workforce_user_id=$1',
      [users[0].id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      recorded_at: new Date(base + 99000),
      lat: 41.000099,
      lng: 29,
    });
  });
  it('late or equal timestamps preserve location and updated_at', async () => {
    const time = new Date(Date.now() - 60000).toISOString();
    expect(
      await run(() =>
        live.record(users[0].id, { lat: 41.01, lng: 29, recordedAt: time }),
      ),
    ).toEqual({ updated: true });
    const before = await db!.dataSource.query(
      'SELECT * FROM workforce.workforce_user_location',
    );
    for (const recordedAt of [
      time,
      new Date(Date.parse(time) - 30000).toISOString(),
    ])
      expect(
        await run(() =>
          live.record(users[0].id, { lat: 41.02, lng: 29, recordedAt }),
        ),
      ).toEqual({ updated: false });
    expect(
      await db!.dataSource.query(
        'SELECT * FROM workforce.workforce_user_location',
      ),
    ).toEqual(before);
  });
  it('uses current team membership and hides inactive personnel', async () => {
    await record(0, 41.01);
    await record(1, 41.02);
    expect(
      (await run(() => live.locations(teams[0].id))).map((x) => x.id),
    ).toEqual([users[0].id]);
    await db!.dataSource
      .getRepository(WorkforceUser)
      .update(users[0].id, { teamId: teams[1].id });
    expect(await run(() => live.locations(teams[0].id))).toEqual([]);
    await db!.dataSource
      .getRepository(WorkforceUser)
      .update(users[0].id, { isActive: false });
    expect((await run(() => live.locations())).map((x) => x.id)).toEqual([
      users[1].id,
    ]);
    expect((await run(() => live.nearby(orderId))).map((x) => x.id)).toEqual([
      users[1].id,
    ]);
    await expect(record(0, 41.01)).rejects.toMatchObject({
      error: { statusCode: 409 },
    });
  });
  it('returns 404 for missing personnel/job and 409 for job without location', async () => {
    await expect(
      run(() =>
        live.record(2147483647, {
          lat: 41,
          lng: 29,
          recordedAt: new Date().toISOString(),
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 404 } });
    await expect(run(() => live.nearby(2147483647))).rejects.toMatchObject({
      error: { statusCode: 404 },
    });
    await db!.dataSource.query(
      'UPDATE workforce.work_order SET location=NULL WHERE id=$1',
      [orderId],
    );
    await expect(run(() => live.nearby(orderId))).rejects.toMatchObject({
      error: { statusCode: 409 },
    });
  });
  it('rejects reversed coordinates and future dates without writing', async () => {
    for (const dto of [
      { lat: 29, lng: 41, recordedAt: new Date().toISOString() },
      {
        lat: 41,
        lng: 29,
        recordedAt: new Date(Date.now() + 120000).toISOString(),
      },
    ])
      await expect(
        run(() => live.record(users[0].id, dto)),
      ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(
      await db!.dataSource.query(
        'SELECT * FROM workforce.workforce_user_location',
      ),
    ).toEqual([]);
  });
  it('excludes exactly five minute old data, preserves teamless staff, cascades on delete and creates indexes', async () => {
    await record(0, 41);
    await db!.dataSource
      .getRepository(WorkforceUser)
      .update(users[0].id, { teamId: null });
    expect((await run(() => live.locations()))[0]).toMatchObject({
      teamId: null,
      teamName: null,
    });
    await db!.dataSource.transaction(async (manager) => {
      await manager.query(
        "UPDATE workforce.workforce_user_location SET recorded_at=CURRENT_TIMESTAMP-INTERVAL '5 minutes'",
      );
      // Same transaction timestamp: strict cutoff excludes the exact boundary.
      const inTransaction = new LiveService({
        manager,
      } as DataSource);
      expect(await run(() => inTransaction.locations())).toEqual([]);
    });
    const indexes = await db!.dataSource.query(
      "SELECT indexdef FROM pg_indexes WHERE schemaname='workforce' AND tablename='workforce_user_location'",
    );
    expect(
      indexes.some((i: { indexdef: string }) =>
        i.indexdef.includes('USING gist'),
      ),
    ).toBe(true);
    await db!.dataSource.getRepository(WorkforceUser).delete(users[0].id);
    expect(
      await db!.dataSource.query(
        'SELECT * FROM workforce.workforce_user_location',
      ),
    ).toEqual([]);
  });
});
