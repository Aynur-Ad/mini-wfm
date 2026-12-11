import {
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
  describe,
  it,
  expect,
} from 'vitest';
import { AuthSessionsService } from '../accounts/auth-sessions.service.js';
import { AuthSession } from '../accounts/entities/auth-session.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
describe('Kalıcı tarayıcı oturumları — PostgreSQL', () => {
  let db: PostgresTestDatabase | undefined,
    service: AuthSessionsService,
    accountId: number;
  const key = { sessionId: 'a'.repeat(32), tokenHash: 'b'.repeat(64) };
  const create = () =>
    service.create({
      ...key,
      accountId,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    });
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    service = new AuthSessionsService(db.dataSource.getRepository(AuthSession));
  });
  beforeEach(async () => {
    accountId = (
      await db!.dataSource
        .getRepository(Account)
        .findOneByOrFail({ username: db!.initialAdmin.username })
    ).id;
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });
  it('yenileme, eski token reddi ve çıkış iptali çalışır', async () => {
    await create();
    const next = { ...key, tokenHash: 'c'.repeat(64) };
    expect(
      (await service.rotate({ ...key, nextTokenHash: next.tokenHash })).user.id,
    ).toBe(accountId);
    await expect(
      service.rotate({ ...key, nextTokenHash: 'd'.repeat(64) }),
    ).rejects.toMatchObject({ error: { statusCode: 401 } });
    await service.revoke(next);
    await expect(
      service.rotate({ ...next, nextTokenHash: 'd'.repeat(64) }),
    ).rejects.toMatchObject({ error: { statusCode: 401 } });
  });
  it('iki eşzamanlı yenilemeden yalnızca biri başarılı olur', async () => {
    await create();
    const results = await Promise.allSettled([
      service.rotate({ ...key, nextTokenHash: 'c'.repeat(64) }),
      service.rotate({ ...key, nextTokenHash: 'd'.repeat(64) }),
    ]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
  });
  it('pasif hesap yenileme yapamaz', async () => {
    await create();
    await db!.dataSource
      .getRepository(Account)
      .update(accountId, { isActive: false });
    await expect(
      service.rotate({ ...key, nextTokenHash: 'c'.repeat(64) }),
    ).rejects.toMatchObject({ error: { statusCode: 401 } });
  });
});
