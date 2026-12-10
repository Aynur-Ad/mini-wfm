import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { AccountNotificationsService } from './account-notifications.service.js';
import { AccountNotificationsController } from './account-notifications.controller.js';
function setup() {
  const query = vi.fn();
  return {
    query,
    service: new AccountNotificationsService({
      query,
    } as unknown as DataSource),
  };
}
it('okuma ilk zamanı COALESCE ile korur; hesap ve bildirim aynı sorguda sınırlandırılır', async () => {
  const s = setup();
  const row = { id: 8, readAt: new Date('2026-12-01T10:00:00Z') };
  s.query.mockResolvedValue([[row], 1]);
  expect(await s.service.read(2, 8)).toBe(row);
  expect(s.query.mock.calls[0][0]).toContain(
    'COALESCE(read_at,CURRENT_TIMESTAMP)',
  );
  expect(s.query.mock.calls[0][1]).toEqual([2, 8]);
});
it('başka hesaba ait veya olmayan bildirime aynı 404 döner', async () => {
  const s = setup();
  s.query.mockResolvedValue([[], 0]);
  await expect(s.service.read(2, 8)).rejects.toMatchObject({
    error: { statusCode: 404 },
  });
});
it('hesap ID payload verisinden değil aktörden gelir', async () => {
  const service = {
    list: vi.fn(),
    count: vi.fn(),
    read: vi.fn(),
    readAll: vi.fn(),
  };
  const c = new AccountNotificationsController(
    service as unknown as AccountNotificationsService,
  );
  await c.list({
    actor: { id: 2, role: 'VIEWER' },
    data: { page: 1, unreadOnly: true, accountId: 999 } as { page: number },
  });
  expect(service.list).toHaveBeenCalledWith(2, 1, true);
  expect(() => c.count({ actor: null })).toThrow();
  expect(service.count).not.toHaveBeenCalled();
});
it('sayfa sınırı ve okunmamış filtresi SQL parametresidir', async () => {
  const s = setup();
  s.query.mockResolvedValue([{ data: [], total: 0 }]);
  expect(await s.service.list(2, 3, true)).toEqual({
    data: [],
    total: 0,
    page: 3,
    limit: 10,
  });
  expect(s.query.mock.calls[0][1]).toEqual([2, true, 20]);
  await expect(s.service.list(2, 0)).rejects.toMatchObject({
    error: { statusCode: 400 },
  });
});
it('tümünü okuma yalnız hesabın okunmamış kayıtlarını değiştirir ve somut yanıt verir', async () => {
  const s = setup();
  s.query.mockResolvedValue([[{ id: 1 }, { id: 2 }], 2]);
  expect(await s.service.readAll(7)).toEqual({ updated: 2 });
  expect(s.query.mock.calls[0][0]).toContain(
    'account_id=$1 AND read_at IS NULL',
  );
  s.query.mockResolvedValue([[], 0]);
  expect(await s.service.readAll(7)).toEqual({ updated: 0 });
});
it('temizlik kesim noktası tam 90 gün öncesi, yalnız okunmuş ve kesin eski kayıtlardır', async () => {
  const s = setup();
  s.query.mockResolvedValue([[{ id: 1 }], 1]);
  expect(await s.service.purge(new Date('2026-12-02T00:00:00Z'))).toBe(1);
  expect(s.query.mock.calls[0][1]).toEqual([new Date('2026-09-03T00:00:00Z')]);
  expect(s.query.mock.calls[0][0]).toContain(
    'read_at IS NOT NULL AND created_at < $1',
  );
  s.query.mockResolvedValue([[], 0]);
  expect(await s.service.purge(new Date('2026-12-02T00:00:00Z'))).toBe(0);
});
