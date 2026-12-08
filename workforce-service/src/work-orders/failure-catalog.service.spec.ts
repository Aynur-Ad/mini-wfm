import { beforeEach, describe, it, expect, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import {
  FailureCatalogService,
  normalizeMappingCode,
} from './failure-catalog.service.js';
import { defaultCatalog } from './catalog-model.js';
import type { CatalogNode, CatalogAction } from './catalog-types.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
const actor = { id: 1, username: 'admin', role: AccountRole.ADMIN };
const tables = [
  'reason_code',
  'cause_code',
  'root_cause_code',
  'solution_code',
];
const fields = ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'];
describe('Katalog tanımları ve bağımsız zincir kuralları', () => {
  const query = vi.fn();
  const manager = { query };
  const source = { manager, transaction: vi.fn() };
  const service = new FailureCatalogService(source as unknown as DataSource);
  let nodes: CatalogNode[], revision: number, chainExists: boolean;
  const run = <T>(fn: () => Promise<T>) =>
    requestContext.run({ correlationId: 'catalog-test', actor }, fn);
  beforeEach(() => {
    vi.resetAllMocks();
    revision = 1;
    chainExists = true;
    nodes = defaultCatalog().nodes.map((n, i) => ({
      id: i + 1,
      code: n.code,
      field: n.field,
      description: n.description,
      descriptionEn: n.descriptionEn,
      active: true,
      mappingCode: null,
    }));
    source.transaction.mockImplementation((fn) => fn(manager));
    query.mockImplementation(async (sql: string, args: unknown[] = []) => {
      if (sql.startsWith('SELECT revision')) return [{ revision }];
      if (sql.startsWith('UPDATE workforce.catalog_metadata')) {
        revision = args[0] as number;
        return [];
      }
      if (sql.startsWith('SELECT set_config')) return [{}];
      if (sql.startsWith('SELECT EXISTS'))
        return [
          {
            found: sql.includes('workforce.work_order WHERE')
              ? false
              : chainExists,
          },
        ];
      if (sql.includes('COUNT(*)')) return [{ total: 2 }];
      const i = tables.findIndex((t) => sql.includes('workforce.' + t));
      if (sql.startsWith('SELECT id, code')) {
        const records = nodes.filter((n) => n.field === fields[i]);
        if (sql.includes('code = ANY'))
          return records.filter((n) => (args[0] as string[]).includes(n.code));
        if (sql.includes('WHERE id=$1'))
          return records.filter((n) => n.id === args[0]);
        if (sql.includes('mapping_code=$1'))
          return records.filter((n) => n.active && n.mappingCode === args[0]);
        return records;
      }
      if (sql.startsWith('SELECT n.id')) return [];
      if (sql.startsWith('SELECT id,reason_id')) return [];
      if (sql.includes('RETURNING') && i >= 0) {
        const old = nodes.find(
          (n) => n.field === fields[i] && n.id === args[5],
        );
        const n: CatalogNode = {
          id: old?.id ?? 999,
          code: args[0] as string,
          field: fields[i] as CatalogNode['field'],
          description: args[1] as string,
          descriptionEn: args[2] as string,
          mappingCode: args[3] as string | null,
          active: args[4] as boolean,
        };
        return sql.startsWith('INSERT') ? [n] : [[n], 1];
      }
      if (sql.startsWith('UPDATE workforce.catalog_filter'))
        return [[{ id: 1 }], 1];
      return [];
    });
  });
  it.each([AccountRole.PLANNER, AccountRole.VIEWER])(
    'yetkisiz %s katalog yazamaz',
    async (role) => {
      await expect(
        requestContext.run(
          { correlationId: 'deny', actor: { ...actor, role } },
          () => service.mutate({ kind: 'reset' }, 1),
        ),
      ).rejects.toMatchObject({ error: { statusCode: 403 } });
      expect(query).not.toHaveBeenCalled();
    },
  );
  it('eski revizyonu değişiklik yapmadan reddeder', async () => {
    await expect(
      run(() => service.mutate({ kind: 'reset' }, 9)),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(
      false,
    );
  });
  it('kod kimliği sayısaldır, lookup ve mapping iş kodunu kullanır', async () => {
    nodes[0].mappingCode = 'OMS_01';
    expect((await service.lookup(['ARZ-01']))[0]).toMatchObject({
      id: 1,
      code: 'ARZ-01',
    });
    expect((await service.findActiveByMappingCode(' oms_01 '))[0].id).toBe(1);
  });
  it('sayfalama tüm üst seçimleri EXISTS içinde kullanır; üyelikler sonuçları çoğaltmaz', async () => {
    const result = await service.children('resolutionCode', 'KNK-01', {
      reasonCode: 'ARZ-01',
      causeCode: 'SBP-01',
      page: 2,
      limit: 10,
    });
    expect(result.total).toBe(2);
    const [sql, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT n.id'),
    )!;
    expect(sql).toContain('EXISTS');
    expect(sql).toContain('r.code=$2');
    expect(sql).toContain('c.code=$3');
    expect(sql).toContain('k.code=$4');
    expect(args).toEqual(['', 'ARZ-01', 'SBP-01', 'KNK-01', 10, 10]);
  });
  it('çözüm seçilince neden seçeneklerini ters yönde daraltır ve kendi alanını filtreye katmaz', async () => {
    await service.children('reasonCode', undefined, {
      flexible: true,
      reasonCode: 'ARZ-02',
      resolutionCode: 'CZM-02',
    });
    const [sql, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT n.id'),
    )!;
    expect(sql).toContain('s.code=$2');
    expect(sql).not.toContain('r.code=$');
    expect(sql).toContain('c.is_active');
    expect(sql).toContain('k.is_active');
    expect(args).toEqual(['', 'CZM-02', 40, 0]);
  });
  it('üst seçim olmadan çözüm seçeneklerini yükleyebilir', async () => {
    await service.children('resolutionCode', undefined, { flexible: true });
    const [sql] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT n.id'),
    )!;
    expect(sql).toContain('f.resolution_id=n.id');
    expect(sql).toContain('r.is_active');
  });
  it('ortadan ve sondan yapılan seçimleri aynı zincirde AND ile doğrular', async () => {
    await service.selectionNodes(
      {
        faultCodeVersion: 'edas-v2',
        causeCode: 'SBP-01',
        resolutionCode: 'CZM-02',
      },
      manager as never,
    );
    const [sql, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT EXISTS'),
    )!;
    expect(sql).toContain('c.code=$1 AND s.code=$2');
    expect(args).toEqual(['SBP-01', 'CZM-02']);
  });
  it('yalnız çözüm kodunu kaydetmek geçerli bir aktif zincir varsa mümkündür', async () => {
    const result = await service.selectionNodes(
      { faultCodeVersion: 'edas-v2', resolutionCode: 'CZM-02' },
      manager as never,
    );
    expect(result).toHaveLength(1);
    expect(result[0].chainValidated).toBe(true);
  });
  it('tam üst seçimler olmadan alt listeyi sorgulamaz', async () => {
    await expect(
      service.children('rootCauseCode', 'SBP-01'),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
  it.each(['includeInactive', 'definitionsOnly'] as const)(
    '%s yalnızca Admin tarafından kullanılabilir',
    async (key) => {
      await expect(
        service.children('reasonCode', undefined, { [key]: true }),
      ).rejects.toMatchObject({ error: { statusCode: 403 } });
    },
  );
  it('yönetici kod tanımlarını zincirden bağımsız okuyabilir', async () => {
    await run(() =>
      service.children('resolutionCode', undefined, { definitionsOnly: true }),
    );
    const [sql] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT n.id'),
    )!;
    expect(sql).not.toContain('EXISTS');
  });
  it('sahte çapraz kombinasyonu backend reddeder', async () => {
    chainExists = false;
    await expect(
      service.selectionNodes(
        {
          faultCodeVersion: 'edas-v2',
          reasonCode: 'ARZ-01',
          causeCode: 'SBP-01',
          rootCauseCode: 'KNK-02',
        },
        manager as never,
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
  it('zincir doğrulaması tüm seçilmiş kodları birlikte sorgular', async () => {
    await service.selectionNodes(
      {
        faultCodeVersion: 'edas-v2',
        reasonCode: 'ARZ-01',
        causeCode: 'SBP-01',
        rootCauseCode: 'KNK-02',
      },
      manager as never,
    );
    const [sql, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT EXISTS'),
    )!;
    expect(sql).toContain('f.is_active');
    expect(sql).toContain('k.is_active');
    expect(args).toEqual(['ARZ-01', 'SBP-01', 'KNK-02']);
  });
  it('değişmemiş geçmiş kodlar için arşivlenmiş zincirin varlığı yeterlidir', async () => {
    const selection = {
      faultCodeVersion: 'edas-v2',
      reasonCode: 'ARZ-01',
      causeCode: 'SBP-01',
    };
    await service.selectionNodes(selection, manager as never, selection);
    const [sql] = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT EXISTS'),
    )!;
    expect(sql).not.toContain('f.is_active');
  });
  it('yeni tanımda id vermez ve zinciri üretilmiş id üzerinden kaydeder', async () => {
    const result = await run(() =>
      service.mutate(
        {
          kind: 'add',
          field: 'causeCode',
          context: { reasonCode: 'ARZ-01' },
          code: 'SBP-99',
          description: 'Yeni',
          mappingCode: ' oms_99 ',
        },
        1,
      ),
    );
    expect(result.node).toMatchObject({
      id: 999,
      code: 'SBP-99',
      mappingCode: 'OMS_99',
    });
    const [insert] = query.mock.calls.find(([sql]) =>
      sql.startsWith('INSERT INTO workforce.cause_code'),
    )!;
    expect(insert).not.toContain('(id,');
    const [, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('INSERT INTO workforce.catalog_filter'),
    )!;
    expect(args).toEqual([1, 999, null, null]);
    expect(result.revision).toBe(2);
  });
  it('mevcut kod başka nedene bağlanırken ikinci kod tanımı üretmez', async () => {
    const cause = nodes.find((n) => n.code === 'SBP-01')!;
    await run(() =>
      service.mutate(
        {
          kind: 'link',
          field: 'causeCode',
          id: cause.id,
          context: { reasonCode: 'ARZ-02' },
        },
        1,
      ),
    );
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('INSERT INTO workforce.cause_code'),
      ),
    ).toBe(false);
    expect(
      query.mock.calls.some(([sql]) =>
        sql.startsWith('INSERT INTO workforce.catalog_filter'),
      ),
    ).toBe(true);
  });
  it('zincirden ayırma yalnız seçilen öneki arşivler; tanımları değiştirmez', async () => {
    const cause = nodes.find((n) => n.code === 'SBP-01')!;
    await run(() =>
      service.mutate(
        {
          kind: 'unlink',
          field: 'causeCode',
          id: cause.id,
          context: { reasonCode: 'ARZ-02' },
        },
        1,
      ),
    );
    const [sql, args] = query.mock.calls.find(([sql]) =>
      sql.startsWith('UPDATE workforce.catalog_filter'),
    )!;
    expect(sql).toContain('reason_id=$1 AND cause_id=$2');
    expect(args).toEqual([
      nodes.find((n) => n.code === 'ARZ-02')!.id,
      cause.id,
    ]);
    expect(
      query.mock.calls.some(([sql]) =>
        tables.some((table) => sql.startsWith(`UPDATE workforce.${table} `)),
      ),
    ).toBe(false);
  });
  it.each([0, -1, 'ARZ-01'])('sayısal kimlik doğrulanır: %s', async (id) => {
    await expect(
      run(() =>
        service.mutate(
          { kind: 'delete', field: 'reasonCode', id } as CatalogAction,
          1,
        ),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
  it.each([null, '', '  oms_01  '])(
    'mapping kodu normalizasyonu: %s',
    (value) => {
      expect(normalizeMappingCode(value)).toBe(
        value?.trim().toUpperCase() || null,
      );
    },
  );
  it('geçersiz mapping türü reddedilir', () =>
    expect(() => normalizeMappingCode(12)).toThrow());
});
