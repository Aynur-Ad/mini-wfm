import 'reflect-metadata';
import { it, expect, vi } from 'vitest';
import type { DataSource, TransactionStartEvent } from 'typeorm';
import { AuditContextSubscriber } from './audit-context.subscriber.js';
import { listAuditLogs } from './audit-query.js';
import { requestContext } from '../logging/request-context.js';
import { AccountRole } from '../../accounts/account-role.js';
const actor = { id: 1, username: 'admin', role: AccountRole.ADMIN };
it('transaction context stores identity and correlation without unexpected secrets', async () => {
  const query = vi.fn().mockResolvedValue([]);
  await requestContext.run(
    {
      actor: { ...actor, password: 'do-not-log' } as typeof actor,
      correlationId: 'trace-1',
    },
    () =>
      new AuditContextSubscriber().afterTransactionStart({
        queryRunner: { query },
      } as unknown as TransactionStartEvent),
  );
  expect(query).toHaveBeenCalledWith(
    "SELECT set_config('mwfm.audit_context',$1,true)",
    [
      JSON.stringify({
        actorId: 1,
        actorName: 'admin',
        actorRole: 'ADMIN',
        correlationId: 'trace-1',
      }),
    ],
  );
  expect(JSON.stringify(query.mock.calls)).not.toContain('do-not-log');
});
it('no inherited account is used by background jobs', async () => {
  const query = vi.fn().mockResolvedValue([]);
  await new AuditContextSubscriber().afterTransactionStart({
    queryRunner: { query },
  } as unknown as TransactionStartEvent);
  expect(JSON.parse(query.mock.calls[0][1][0]).actorId).toBeNull();
});
it.each([AccountRole.VIEWER, AccountRole.PLANNER])(
  'denies audit queries from %s before any SQL',
  async (role) => {
    const transaction = vi.fn();
    await expect(
      requestContext.run(
        { actor: { ...actor, role }, correlationId: 'denied' },
        () => listAuditLogs({ transaction } as unknown as DataSource, {}),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 403 } });
    expect(transaction).not.toHaveBeenCalled();
  },
);
it('uses bind parameters, stable paging and a read snapshot', async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([{ total: 1 }])
    .mockResolvedValueOnce([{ id: '5' }]);
  const transaction = vi.fn(async (_isolation, fn) => fn({ query }));
  const value = "9' OR 1=1 --";
  const result = await requestContext.run(
    { actor, correlationId: 'list' },
    () =>
      listAuditLogs({ transaction } as unknown as DataSource, {
        entityType: 'work_order_comment',
        entityId: value,
        page: 2,
        limit: 20,
      }),
  );
  expect(result.total).toBe(1);
  expect(transaction.mock.calls[0][0]).toBe('REPEATABLE READ');
  expect(query.mock.calls[1][0]).not.toContain(value);
  expect(query.mock.calls[1][1]).toEqual([
    'work_order_comment',
    value,
    null,
    null,
    null,
    null,
    20,
    20,
  ]);
});
