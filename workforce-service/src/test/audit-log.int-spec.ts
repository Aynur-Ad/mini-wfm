import { beforeAll, afterAll, it, expect } from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
import { listAuditLogs } from '../common/audit/audit-query.js';
let db: PostgresTestDatabase;
const actor = { id: 1, username: 'admin', role: AccountRole.ADMIN };
const run = <T>(fn: () => T) =>
  requestContext.run({ actor, correlationId: 'audit-int' }, fn);
beforeAll(async () => {
  db = await startPostgresTestDatabase();
}, 180000);
afterAll(async () => {
  await db?.stop();
});
it('real PostgreSQL: row change and audit are atomic, sensitive values excluded, history immutable', async () => {
  let id = 0;
  await run(() =>
    db.dataSource.transaction(async (m) => {
      const [r] = await m.query(
        `INSERT INTO workforce.work_order(code,title,priority,due_at,created_by_id) VALUES('AUDIT-1','Audit','MEDIUM','2099-01-01',1) RETURNING id`,
      );
      id = r.id;
      await m.query(
        `INSERT INTO workforce.work_order_comment(work_order_id,author_id,body) VALUES($1,1,'önce')`,
        [id],
      );
    }),
  );
  await run(() =>
    db.dataSource.transaction((m) =>
      m.query(
        `UPDATE workforce.work_order_comment SET body='sonra' WHERE work_order_id=$1`,
        [id],
      ),
    ),
  );
  await run(() =>
    db.dataSource.transaction((m) =>
      m.query(
        'DELETE FROM workforce.work_order_comment WHERE work_order_id=$1',
        [id],
      ),
    ),
  );
  const history = await run(() =>
    listAuditLogs(db.dataSource, { entityType: 'work_order_comment' }),
  );
  const rows = history.data.filter(
    (r: { correlationId: string }) => r.correlationId === 'audit-int',
  );
  expect(rows).toHaveLength(3);
  expect(rows[0].before.body).toBe('sonra');
  expect(rows[0].after).toBeNull();
  expect(rows[1].before.body).toBe('önce');
  expect(rows[0].actorId).toBe(1);
  await expect(
    run(() =>
      db.dataSource.transaction(async (m) => {
        await m.query(
          `INSERT INTO workforce.team(name) VALUES('Audit rollback')`,
        );
        throw new Error('rollback');
      }),
    ),
  ).rejects.toThrow('rollback');
  expect(
    (
      await db.dataSource.query(
        `SELECT count(*)::int n FROM workforce.audit_log WHERE after_data->>'name'='Audit rollback'`,
      )
    )[0].n,
  ).toBe(0);
  await run(() =>
    db.dataSource.transaction((m) =>
      m.query(
        `UPDATE workforce.account SET password_hash='not-a-real-hash' WHERE id=1`,
      ),
    ),
  );
  const accounts = await run(() =>
    listAuditLogs(db.dataSource, { entityType: 'account' }),
  );
  expect(accounts.data[0].changedFields).toContain('password_hash');
  expect(JSON.stringify(accounts)).not.toContain('not-a-real-hash');
  await expect(
    db.dataSource.query('DELETE FROM workforce.audit_log'),
  ).rejects.toThrow();
  await expect(
    db.dataSource.query('TRUNCATE workforce.audit_log'),
  ).rejects.toThrow();
  await expect(
    requestContext.run(
      { actor: { ...actor, role: AccountRole.VIEWER }, correlationId: 'deny' },
      () => listAuditLogs(db.dataSource, {}),
    ),
  ).rejects.toMatchObject({ error: { statusCode: 403 } });
});
