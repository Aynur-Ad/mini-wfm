import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { ZonesService } from './zones.service.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
const square = {
  type: 'Polygon',
  coordinates: [
    [
      [29, 41],
      [29.01, 41],
      [29.01, 41.01],
      [29, 41],
    ],
  ],
};
describe('Ekip bölgesi servis kuralları', () => {
  const query = vi.fn();
  const source = {
    manager: { query },
    transaction: vi.fn(
      async (fn: (manager: { query: typeof query }) => Promise<unknown>) =>
        fn({ query }),
    ),
  };
  const service = new ZonesService(source as unknown as DataSource);
  const run = <T>(fn: () => Promise<T>, role = AccountRole.ADMIN) =>
    requestContext.run(
      { correlationId: 'zone-test', actor: { id: 1, username: 'admin', role } },
      fn,
    );
  beforeEach(() => {
    vi.clearAllMocks();
    query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SELECT id FROM')) return [{ id: 1 }];
      if (sql.includes('ST_IsValid')) return [{ valid: true }];
      if (sql.startsWith('WITH candidate')) return [];
      if (sql.includes('EXISTS(SELECT 1 FROM'))
        return [{ found: true, zone: null }];
      if (sql.startsWith('SELECT z.id'))
        return [{ id: 1, teamId: 1, area: square }];
      return [];
    });
  });
  it('gövdeden yetki üretmez; planner/viewer yazamaz', async () => {
    for (const role of [AccountRole.PLANNER, AccountRole.VIEWER]) {
      await expect(
        run(() => service.put(1, square), role),
      ).rejects.toMatchObject({ error: { statusCode: 403 } });
      await expect(run(() => service.remove(1), role)).rejects.toMatchObject({
        error: { statusCode: 403 },
      });
    }
    expect(source.transaction).not.toHaveBeenCalled();
  });
  it('actor eksikse yazma reddedilir', async () => {
    await expect(service.put(1, square)).rejects.toMatchObject({
      error: { statusCode: 401 },
    });
  });
  it('geçersiz ID veya SQL metni olabilecek koordinatı sorgulamadan reddeder', async () => {
    await expect(run(() => service.put(0, square))).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
    await expect(
      run(() =>
        service.put(1, {
          type: 'Polygon',
          coordinates: [
            [
              ['29); DROP TABLE team;--', 41],
              [29, 41],
              [29, 41],
              [29, 41],
            ],
          ],
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(query).not.toHaveBeenCalled();
  });
  it('ekip yoksa 404 verir', async () => {
    query.mockResolvedValue([]);
    await expect(run(() => service.put(99, square))).rejects.toMatchObject({
      error: { statusCode: 404 },
    });
  });
  it('eşzamanlı yazmaları transaction kilidiyle sıralar ve poligonu SQL parametresi olarak taşır', async () => {
    await run(() => service.put(1, square));
    expect(query.mock.calls[0]).toEqual([
      'SELECT pg_advisory_xact_lock($1)',
      [530053],
    ]);
    const [sql, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('INSERT INTO'),
    )!;
    expect(sql).not.toContain(JSON.stringify(square));
    expect(args).toEqual([1, JSON.stringify(square)]);
    expect(sql).toContain('ON CONFLICT(team_id) DO UPDATE');
  });
  it('ST_IsValid false ise 400 döner ve INSERT yapmaz', async () => {
    query.mockImplementation(async (sql: string) =>
      sql.includes('ST_IsValid') ? [{ valid: false }] : [{ id: 1 }],
    );
    await expect(run(() => service.put(1, square))).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('INSERT'))).toBe(
      false,
    );
  });
  it('çakışmada ekip adını 409 ile verir ve kayıt yapmaz', async () => {
    query.mockImplementation(async (sql: string) =>
      sql.includes('ST_IsValid')
        ? [{ valid: true }]
        : sql.startsWith('WITH candidate')
          ? [{ teamName: 'Merkez' }]
          : [{ id: 1 }],
    );
    await expect(run(() => service.put(1, square))).rejects.toMatchObject({
      error: {
        statusCode: 409,
        message: 'Bölge, Merkez ekibinin bölgesiyle çakışıyor',
      },
    });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('INSERT'))).toBe(
      false,
    );
  });
  it('bölgesiz ekip null, mevcut olmayan ekip 404 döner', async () => {
    expect(await service.get(1)).toBeNull();
    query.mockResolvedValue([{ found: false, zone: null }]);
    await expect(service.get(99)).rejects.toMatchObject({
      error: { statusCode: 404 },
    });
  });
  it('konum yoksa SQL çalıştırmaz; nokta boylam/enlem sırası ve kenar kapsama korunur', async () => {
    expect(await service.forLocation(null)).toBeNull();
    expect(query).not.toHaveBeenCalled();
    await service.forLocation({ lat: 41, lng: 29 });
    const [sql, args] = query.mock.calls[0];
    expect(sql).toContain('ST_Covers');
    expect(args).toEqual([
      JSON.stringify({ type: 'Point', coordinates: [29, 41] }),
    ]);
  });
  it('bölge silme transaction içinde parametreli yapılır', async () => {
    await run(() => service.remove(1));
    expect(query).toHaveBeenCalledWith(
      'DELETE FROM workforce.team_zone WHERE team_id=$1',
      [1],
    );
  });
});
