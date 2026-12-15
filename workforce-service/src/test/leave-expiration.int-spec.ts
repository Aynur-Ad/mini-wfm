import { beforeAll, afterAll, it, expect } from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { ExpireLeavesService } from '../leaves/expire-leaves.service.js';
import type { AccountEventsPublisher } from '../leaves/account-events.publisher.js';
let db: PostgresTestDatabase;
beforeAll(async () => {
  db = await startPostgresTestDatabase();
}, 180000);
afterAll(async () => {
  await db?.stop();
});
it('expires only due pending rows and is idempotent on real PostgreSQL', async () => {
  const [person] = await db.dataSource.query(
    `INSERT INTO workforce.workforce_user(first_name,last_name,registration_number) VALUES('Demo','İzin','EXPIRY') RETURNING id`,
  );
  await db.dataSource.query(
    `INSERT INTO workforce.leave_request(workforce_user_id,type,start_date,end_date,workdays,status,created_by_id) VALUES($1,'ANNUAL','2026-12-14','2026-12-14',1,'PENDING',1),($1,'ANNUAL','2026-12-15','2026-12-15',1,'PENDING',1),($1,'ANNUAL','2026-12-14','2026-12-14',1,'APPROVED',1)`,
    [person.id],
  );
  const calls: unknown[] = [];
  const service = new ExpireLeavesService(db.dataSource, {
    publish: async (...args: unknown[]) => {
      calls.push(args);
    },
  } as unknown as AccountEventsPublisher);
  const time = new Date('2026-12-14T00:05:00+03:00');
  expect(await service.expirePendingLeaves(time)).toEqual({ processed: 1 });
  expect(await service.expirePendingLeaves(time)).toEqual({ processed: 0 });
  expect(calls).toHaveLength(1);
  const rows = await db.dataSource.query(
    'SELECT status FROM workforce.leave_request ORDER BY id',
  );
  expect(rows.map((r: { status: string }) => r.status)).toEqual([
    'EXPIRED',
    'PENDING',
    'APPROVED',
  ]);
});
