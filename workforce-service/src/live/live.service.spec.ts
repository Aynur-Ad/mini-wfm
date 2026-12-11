import 'reflect-metadata';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { LiveService } from './live.service.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
describe('Live staff rules', () => {
  const query = vi.fn();
  const transaction = vi.fn((fn: (manager: unknown) => unknown) =>
    fn({ query }),
  );
  const live = new LiveService({
    manager: { query },
    transaction,
  } as unknown as DataSource);
  const run = <T>(fn: () => Promise<T>, role = AccountRole.ADMIN) =>
    requestContext.run(
      { correlationId: 'live-test', actor: { id: 1, username: 'admin', role } },
      fn,
    );
  const dto = { lat: 41.01, lng: 29, recordedAt: '2026-12-09T10:00:00.000Z' };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
    query.mockReset();
    transaction.mockClear();
  });
  afterEach(() => vi.useRealTimers());
  it.each([AccountRole.PLANNER, AccountRole.VIEWER])(
    'rejects location writes by %s before accessing DB',
    async (role) => {
      await expect(run(() => live.record(1, dto), role)).rejects.toMatchObject({
        error: { statusCode: 403 },
      });
      expect(query).not.toHaveBeenCalled();
    },
  );
  it('requires an actor on reads and writes', async () => {
    await expect(live.locations()).rejects.toMatchObject({
      error: { statusCode: 401 },
    });
    await expect(live.record(1, dto)).rejects.toMatchObject({
      error: { statusCode: 401 },
    });
  });
  it.each([
    { ...dto, lat: 29, lng: 41 },
    { ...dto, lat: NaN },
    { ...dto, recordedAt: 'invalid' },
    { ...dto, recordedAt: '2026-02-30T10:00:00Z' },
    { ...dto, recordedAt: '2026-12-09T10:01:00.001Z' },
  ])('rejects invalid/future input before DB access', async (value) => {
    await expect(run(() => live.record(1, value))).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
    expect(query).not.toHaveBeenCalled();
  });
  it.each([
    '2026-12-09T09:59:00.1234567Z',
    '2026-12-09T12:59:00.1234567+03:00',
  ])(
    'accepts PowerShell timestamps through the service: %s',
    async (recordedAt) => {
      query
        .mockResolvedValueOnce([{ isActive: true }])
        .mockResolvedValueOnce([{ workforce_user_id: 7 }]);
      expect(await run(() => live.record(7, { ...dto, recordedAt }))).toEqual({
        updated: true,
      });
      expect(query.mock.calls[1][1]).toEqual([7, 29, 41.01, recordedAt]);
    },
  );
  it('allows exactly one minute ahead and binds coordinates in lng/lat order', async () => {
    query
      .mockResolvedValueOnce([{ isActive: true }])
      .mockResolvedValueOnce([{ workforce_user_id: 7 }]);
    expect(
      await run(() =>
        live.record(7, { ...dto, recordedAt: '2026-12-09T10:01:00Z' }),
      ),
    ).toEqual({ updated: true });
    expect(query.mock.calls[1][1]).toEqual([
      7,
      29,
      41.01,
      '2026-12-09T10:01:00Z',
    ]);
    expect(query.mock.calls[1][0]).toContain(
      'WHERE EXCLUDED.recorded_at > saved.recorded_at',
    );
  });
  it.each([
    [[], 404],
    [[{ isActive: false }], 409],
  ] as const)(
    'rejects missing/inactive personnel',
    async (rows, statusCode) => {
      query.mockResolvedValueOnce(rows);
      await expect(run(() => live.record(7, dto))).rejects.toMatchObject({
        error: { statusCode },
      });
      expect(query).toHaveBeenCalledTimes(1);
    },
  );
  it('returns a concrete acknowledgement for ignored stale updates', async () => {
    query.mockResolvedValueOnce([{ isActive: true }]).mockResolvedValueOnce([]);
    expect(await run(() => live.record(1, dto))).toEqual({ updated: false });
  });
  it.each([0, -1, Infinity, 50001, NaN])(
    'rejects invalid radius %s',
    async (radius) => {
      await expect(run(() => live.nearby(1, radius))).rejects.toMatchObject({
        error: { statusCode: 400 },
      });
      expect(query).not.toHaveBeenCalled();
    },
  );
  it.each([
    [false, false, 404],
    [true, false, 409],
  ] as const)(
    'distinguishes missing job from missing location',
    async (found, hasLocation, statusCode) => {
      query.mockResolvedValue([{ found, hasLocation, items: [] }]);
      await expect(run(() => live.nearby(1))).rejects.toMatchObject({
        error: { statusCode },
      });
    },
  );
  it('uses bound radius, online cutoff and stable distance/id order', async () => {
    query.mockResolvedValue([{ found: true, hasLocation: true, items: [] }]);
    expect(await run(() => live.nearby(9), AccountRole.VIEWER)).toEqual([]);
    expect(query.mock.calls[0][1]).toEqual([9, 5000]);
    expect(query.mock.calls[0][0]).toContain(
      'ST_DWithin(l.location,wo.location,$2)',
    );
    expect(query.mock.calls[0][0]).toContain(
      'ORDER BY result."distanceM", result.id',
    );
  });
  it('filters current team membership without SQL interpolation', async () => {
    query.mockResolvedValue([]);
    await run(() => live.locations(8), AccountRole.PLANNER);
    expect(query.mock.calls[0][1]).toEqual([8]);
    await expect(
      run(() => live.locations('1 OR 1=1' as unknown as number)),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
});
