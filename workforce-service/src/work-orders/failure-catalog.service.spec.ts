import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { FailureCatalogService } from './failure-catalog.service.js';
import { defaultCatalog } from './catalog-model.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
import { faultCodeError, faultCodeUpdateError } from './fault-codes.js';
const actor = { id: 1, username: 'admin', role: AccountRole.ADMIN };
describe('Yönetilen kod kataloğu', () => {
  let snapshot = defaultCatalog();
  const query = vi.fn(),
    manager = { query },
    source = { manager, transaction: vi.fn() },
    service = new FailureCatalogService(source as unknown as DataSource);
  beforeEach(() => {
    vi.resetAllMocks();
    snapshot = defaultCatalog();
    source.transaction.mockImplementation((fn) => fn(manager));
    query.mockImplementation(async (sql: string, parameters: unknown[]) => {
      if (sql.startsWith('SELECT revision'))
        return [{ revision: snapshot.revision, nodes: snapshot.nodes }];
      if (sql.startsWith('SELECT EXISTS')) return [{ found: false }];
      if (sql.startsWith('UPDATE')) {
        snapshot = {
          ...snapshot,
          revision: parameters[0] as number,
          nodes: JSON.parse(parameters[1] as string),
        };
      }
      return [];
    });
  });
  const add = {
    kind: 'add' as const,
    field: 'reasonCode' as const,
    parentId: null,
    code: 'ARZ-99',
    description: 'Özel arıza',
  };
  const run = <T>(fn: () => Promise<T>) =>
    requestContext.run({ correlationId: 'catalog-test', actor }, fn);
  it.each([AccountRole.PLANNER, AccountRole.VIEWER])(
    'doğrudan TCP çağrısında da %s yazamaz',
    async (role) => {
      await expect(
        requestContext.run(
          { correlationId: 'deny', actor: { ...actor, role } },
          () => service.mutate(add, 1),
        ),
      ).rejects.toMatchObject({ error: { statusCode: 403 } });
      expect(source.transaction).not.toHaveBeenCalled();
    },
  );
  it('yeni kod sunucuda saklanır, çocuk listeleri güncel kataloğu kullanır', async () => {
    await run(() => service.mutate(add, 1));
    expect(
      (await service.children('reasonCode')).some((x) => x.id === 'ARZ-99'),
    ).toBe(true);
    expect(snapshot.revision).toBe(2);
  });
  it('eski sürüm üzerine yazmaz', async () => {
    snapshot.revision = 3;
    await expect(run(() => service.mutate(add, 1))).rejects.toMatchObject({
      error: { statusCode: 409 },
    });
    expect(
      query.mock.calls.some(([sql]) => (sql as string).startsWith('UPDATE')),
    ).toBe(false);
  });
  it('kullanılan kodun numarasını değiştirerek geçmişi bozamaz', async () => {
    query.mockImplementation(async (sql: string) =>
      sql.startsWith('SELECT revision')
        ? [{ revision: 1, nodes: snapshot.nodes }]
        : sql.startsWith('SELECT EXISTS')
          ? [{ found: true }]
          : [],
    );
    await expect(
      run(() =>
        service.mutate(
          { kind: 'edit', id: 'ARZ-01', code: 'ARZ-99', description: 'Yeni' },
          1,
        ),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
  });
  it('arşivlenen kod yeni işte reddedilir; mevcut işte korunabilir', async () => {
    await run(() => service.mutate({ kind: 'delete', id: 'ARZ-01' }, 1));
    const codes = {
      faultCodeVersion: 'edas-v2',
      reasonCode: 'ARZ-01',
      causeCode: 'SBP-01',
      rootCauseCode: 'KNK-02',
      resolutionCode: 'CZM-02',
    };
    expect(faultCodeError(codes, snapshot.nodes)).toBeTruthy();
    expect(faultCodeUpdateError(codes, {}, snapshot.nodes)).toBeNull();
  });
  it('tarayıcıya yazılmış sahte kod sunucudaki kataloğu geçemez', () => {
    expect(
      faultCodeError(
        { faultCodeVersion: 'edas-v2', reasonCode: 'ARZ-ZZ' },
        snapshot.nodes,
      ),
    ).toBeTruthy();
  });
});
