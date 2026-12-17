import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { DashboardService, turkeyDay } from './dashboard.service.js';
it.each([
  ['2026-12-14T21:30:00Z', '2026-12-15'],
  ['2026-12-14T20:50:00Z', '2026-12-14'],
  ['2026-12-31T21:00:00Z', '2027-01-01'],
])('Türkiye gün sınırı %s', (now, day) =>
  expect(turkeyDay(new Date(now))).toBe(day),
);
it('ekip sayısından bağımsız 4 sorgu, aynı snapshot ve saat parametresi', async () => {
  const now = new Date('2026-12-15T11:00:00Z'),
    days = Array.from({ length: 7 }, (_, i) => ({
      date: `2026-12-${String(9 + i).padStart(2, '0')}`,
      opened: 0,
      completed: 0,
    }));
  const query = vi
    .fn()
    .mockResolvedValueOnce([
      {
        openWorkOrders: 3,
        overdueWorkOrders: 2,
        urgentOpenWorkOrders: 1,
        unassignedOpenWorkOrders: 1,
        completedToday: 1,
        pendingLeaves: 2,
        onLeaveToday: 1,
      },
    ])
    .mockResolvedValueOnce([{ count: 2, totalActive: 4 }])
    .mockResolvedValueOnce(days)
    .mockResolvedValueOnce([
      { teamId: 7, teamName: 'Batı', openWorkOrders: 3, overdueWorkOrders: 2 },
    ]);
  const transaction = vi.fn(
    async (_level: unknown, fn: (m: { query: typeof query }) => unknown) =>
      fn({ query }),
  );
  const result = await new DashboardService({
    transaction,
  } as unknown as DataSource).buildSummary(now);
  expect(query).toHaveBeenCalledTimes(4);
  expect(transaction.mock.calls[0][0]).toBe('REPEATABLE READ');
  expect(query.mock.calls[0][1]).toEqual([now, '2026-12-15']);
  expect(query.mock.calls[0][0]).toContain("AT TIME ZONE 'Europe/Istanbul'");
  expect(query.mock.calls[2][0]).toContain('COUNT(DISTINCT work_order_id)');
  expect(result).toMatchObject({
    openWorkOrders: 3,
    overdueWorkOrders: 2,
    urgentOpenWorkOrders: 1,
    unassignedOpenWorkOrders: 1,
    completedToday: 1,
    staffOnShiftToday: { count: 2, totalActive: 4 },
    pendingLeaves: 2,
    onLeaveToday: 1,
    last7Days: days,
    generatedAt: now.toISOString(),
  });
});
