import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { DashboardService } from './dashboard.service.js';
import type { WorkforceClient } from '../common/clients/workforce-client.js';
import type { RedisService } from '../common/redis/redis.service.js';
const summary = {
  openWorkOrders: 3,
  overdueWorkOrders: 2,
  urgentOpenWorkOrders: 1,
  unassignedOpenWorkOrders: 1,
  completedToday: 1,
  staffOnShiftToday: { count: 2, totalActive: 4 },
  pendingLeaves: 0,
  onLeaveToday: 0,
  last7Days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(9 + i).padStart(2, '0')}`,
    opened: 0,
    completed: 0,
  })),
  byTeam: [],
  generatedAt: '2026-12-15T11:00:00Z',
};
function setup(cached: string | null = JSON.stringify(summary)) {
  const redis = {
      get: vi.fn().mockResolvedValue(cached),
      set: vi.fn().mockResolvedValue(undefined),
    },
    send = vi.fn().mockReturnValue(of(summary));
  return {
    redis,
    send,
    service: new DashboardService(
      { send } as unknown as WorkforceClient,
      redis as unknown as RedisService,
    ),
  };
}
it('cache hit workforce isteği yapmaz', async () => {
  const s = setup();
  expect(await s.service.summary()).toEqual(summary);
  expect(s.send).not.toHaveBeenCalled();
});
it('cache miss hesaplatır ve 600 sn TTL ile yazar; eşzamanlı soğuk istekler paylaşılır', async () => {
  const s = setup(null);
  const results = await Promise.all([s.service.summary(), s.service.summary()]);
  expect(results).toEqual([summary, summary]);
  expect(s.send).toHaveBeenCalledTimes(1);
  expect(s.redis.set).toHaveBeenCalledWith(
    'mwfm:dashboard:summary',
    JSON.stringify(summary),
    600,
  );
});
it.each(['invalid-json', '{"openWorkOrders":3}'])(
  'bozuk önbellekte kaynağa döner: %s',
  async (cached) => {
    const s = setup(cached);
    expect(await s.service.summary()).toEqual(summary);
    expect(s.send).toHaveBeenCalledTimes(1);
  },
);
it('Redis kapalıysa özet yine döner', async () => {
  const s = setup();
  s.redis.get.mockRejectedValue(new Error('offline'));
  s.redis.set.mockRejectedValue(new Error('offline'));
  expect(await s.service.summary()).toEqual(summary);
});
it('yeni sayaçları içermeyen eski özeti bir kez yeniden hesaplar', async () => {
  const s = setup(
    JSON.stringify({
      ...summary,
      urgentOpenWorkOrders: undefined,
      unassignedOpenWorkOrders: undefined,
    }),
  );
  expect(await s.service.summary()).toEqual(summary);
  expect(s.send).toHaveBeenCalledTimes(1);
  expect(s.redis.set).toHaveBeenCalledOnce();
});
