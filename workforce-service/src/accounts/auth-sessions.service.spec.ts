import { beforeEach, describe, it, expect, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { AuthSessionsService } from './auth-sessions.service.js';
import { AuthSession } from './entities/auth-session.entity.js';
import { Account } from './entities/account.entity.js';
const key = { sessionId: 'a'.repeat(32), tokenHash: 'b'.repeat(64) };
describe('Sunucu tarayıcı oturumları', () => {
  const sessions = {
      findOne: vi.fn(),
      insert: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      manager: { transaction: vi.fn() },
    },
    accounts = { findOneBy: vi.fn() };
  let service: AuthSessionsService;
  beforeEach(() => {
    vi.resetAllMocks();
    accounts.findOneBy.mockResolvedValue({
      id: 7,
      username: 'planner',
      role: 'PLANNER',
      isActive: true,
    });
    sessions.findOne.mockResolvedValue({
      ...key,
      accountId: 7,
      expiresAt: new Date(Date.now() + 60000),
    });
    sessions.manager.transaction.mockImplementation(
      (run: (m: unknown) => unknown) =>
        run({
          getRepository: (entity: unknown) =>
            entity === Account ? accounts : sessions,
        }),
    );
    service = new AuthSessionsService(
      sessions as unknown as Repository<AuthSession>,
    );
  });
  it('yalnızca hash saklar, süresi geçmiş oturumları temizler', async () => {
    const expiresAt = new Date(Date.now() + 3600000).toISOString();
    await service.create({ ...key, accountId: 7, expiresAt });
    expect(sessions.insert).toHaveBeenCalledWith({
      ...key,
      accountId: 7,
      expiresAt: new Date(expiresAt),
    });
    expect(sessions.delete).toHaveBeenCalledOnce();
  });
  it('yenilemede satırı kilitler, hash döndürür ve güvenli kullanıcı bilgisi verir', async () => {
    const result = await service.rotate({
      ...key,
      nextTokenHash: 'c'.repeat(64),
    });
    expect(sessions.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );
    expect(sessions.update).toHaveBeenCalledWith(
      { sessionId: key.sessionId },
      { tokenHash: 'c'.repeat(64) },
    );
    expect(result.user).toEqual({
      id: 7,
      username: 'planner',
      role: 'PLANNER',
    });
    expect(result).not.toHaveProperty('tokenHash');
  });
  it.each(['missing', 'expired', 'wrong-secret', 'inactive'])(
    '%s oturumu reddeder ve token döndürmez',
    async (condition) => {
      if (condition === 'missing') sessions.findOne.mockResolvedValue(null);
      if (condition === 'expired')
        sessions.findOne.mockResolvedValue({
          ...key,
          accountId: 7,
          expiresAt: new Date(0),
        });
      if (condition === 'wrong-secret')
        sessions.findOne.mockResolvedValue({
          ...key,
          tokenHash: 'f'.repeat(64),
          accountId: 7,
          expiresAt: new Date(Date.now() + 60000),
        });
      if (condition === 'inactive') accounts.findOneBy.mockResolvedValue(null);
      await expect(
        service.rotate({ ...key, nextTokenHash: 'c'.repeat(64) }),
      ).rejects.toMatchObject({ error: { statusCode: 401 } });
      expect(sessions.update).not.toHaveBeenCalled();
    },
  );
  it('yenilenmiş oturumda eski token tekrar kullanılamaz', async () => {
    sessions.update.mockImplementation(async () => {
      sessions.findOne.mockResolvedValue({
        ...key,
        tokenHash: 'c'.repeat(64),
        accountId: 7,
        expiresAt: new Date(Date.now() + 60000),
      });
    });
    await service.rotate({ ...key, nextTokenHash: 'c'.repeat(64) });
    await expect(
      service.rotate({ ...key, nextTokenHash: 'd'.repeat(64) }),
    ).rejects.toMatchObject({ error: { statusCode: 401 } });
  });
  it('30 günden uzun, geçmiş veya yanlış biçimli oturum oluşturmaz', async () => {
    for (const expiresAt of [
      new Date(0).toISOString(),
      new Date(Date.now() + 32 * 86400000).toISOString(),
      'invalid',
    ])
      await expect(
        service.create({ ...key, accountId: 7, expiresAt }),
      ).rejects.toMatchObject({ error: { statusCode: 401 } });
    await expect(
      service.rotate({
        ...key,
        tokenHash: 'wrong',
        nextTokenHash: 'c'.repeat(64),
      }),
    ).rejects.toMatchObject({ error: { statusCode: 401 } });
  });
  it('çıkışta yalnızca ilgili tarayıcı oturumunu iptal eder', async () => {
    await service.revoke(key);
    expect(sessions.delete).toHaveBeenCalledWith(key);
  });
});
