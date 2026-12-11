import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import {
  FailureCatalogService,
  normalizeMappingCode,
} from './failure-catalog.service.js';
import { defaultCatalog } from './catalog-model.js';
import type { CatalogNode } from './catalog-model.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
const actor = { id: 1, username: 'admin', role: AccountRole.ADMIN };
const fields = ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'];
const tables = [
  'work_order_reasons',
  'work_order_causes',
  'work_order_root_causes',
  'work_order_resolutions',
];
describe('Mapping kodu ve denetimli katalog', () => {
  let records: CatalogNode[], revision: number;
  const query = vi.fn(),
    manager = { query },
    source = { manager, transaction: vi.fn() },
    service = new FailureCatalogService(source as unknown as DataSource);
  const run = <T>(fn: () => Promise<T>) =>
    requestContext.run({ correlationId: 'mapping-test', actor }, fn);
  beforeEach(() => {
    vi.resetAllMocks();
    records = defaultCatalog().nodes.map((node) => ({
      ...node,
      mappingCode: null,
    }));
    revision = 1;
    source.transaction.mockImplementation((fn) => fn(manager));
    query.mockImplementation(async (sql: string, args: unknown[] = []) => {
      if (sql.startsWith('SELECT revision')) return [{ revision }];
      if (sql.startsWith('SELECT set_config')) return [{}];
      if (sql.startsWith('SELECT EXISTS')) return [{ found: false }];
      if (sql.includes('COUNT(*)')) return [{ total: 4 }];
      const table = tables.findIndex((name) =>
        sql.includes('workforce.' + name),
      );
      if (sql.startsWith('SELECT id, code')) {
        let rows = records.filter((node) => node.field === fields[table]);
        if (sql.includes('id = ANY'))
          rows = rows.filter((n) => (args[0] as string[]).includes(n.id));
        else if (sql.includes('mapping_code=$1'))
          rows = rows.filter((n) => n.active && n.mappingCode === args[0]);
        else if (table > 0) rows = rows.filter((n) => n.parentId === args[1]);
        return rows.slice(0, 40);
      }
      if (sql.startsWith('SELECT id FROM'))
        return records
          .filter(
            (n) =>
              n.field === fields[table] &&
              (args[0] as string[]).includes(n.parentId ?? ''),
          )
          .map((n) => ({ id: n.id }));
      if (sql.includes('RETURNING')) {
        const old = sql.startsWith('UPDATE')
          ? records.find((n) => n.id === args[5])
          : undefined;
        const node: CatalogNode = {
          id: args[0] as string,
          code: args[0] as string,
          field: fields[table] as CatalogNode['field'],
          parentId: old ? old.parentId : ((args[5] as string) ?? null),
          description: args[1] as string,
          descriptionEn: args[2] as string,
          mappingCode: args[3] as string | null,
          active: args[4] as boolean,
          updatedAt: '2026-12-02T12:00:00Z',
          updatedBy: 'admin',
        };
        records = records.filter((n) => n.id !== old?.id);
        records.push(node);
        return sql.startsWith('UPDATE') ? [[node], 1] : [node];
      }
      if (sql.startsWith('UPDATE workforce.catalog_filter')) {
        revision = args[0] as number;
        return [];
      }
      if (sql.startsWith('UPDATE') && sql.includes('SET is_active=false')) {
        for (const node of records)
          if (
            node.field === fields[table] &&
            (args[0] as string[] | undefined)?.includes(node.id)
          )
            node.active = false;
      }
      return [];
    });
  });
  it.each([AccountRole.PLANNER, AccountRole.VIEWER])(
    '%s yazamaz ve pasif listeleri isteyemez',
    async (role) => {
      await expect(
        requestContext.run(
          { correlationId: 'deny', actor: { ...actor, role } },
          () => service.mutate({ kind: 'delete', id: 'ARZ-01' }, 1),
        ),
      ).rejects.toMatchObject({ error: { statusCode: 403 } });
      await expect(
        service.children('reasonCode', undefined, { includeInactive: true }),
      ).rejects.toMatchObject({ error: { statusCode: 403 } });
    },
  );
  it('mapping trim/uppercase; boş değer null; uzun ve yanlış tür reddedilir', () => {
    expect(normalizeMappingCode('  oms_arz_01  ')).toBe('OMS_ARZ_01');
    expect(normalizeMappingCode('  ')).toBeNull();
    expect(normalizeMappingCode(null)).toBeNull();
    expect(() => normalizeMappingCode('X'.repeat(101))).toThrow();
    expect(() => normalizeMappingCode(123)).toThrow();
  });
  it('kısmi güncelleme diğer alanları korur ve aktörü transaction-local ayarlar', async () => {
    const before = records.find((n) => n.id === 'CZM-02')!;
    const result = await run(() =>
      service.update(
        'resolutionCode',
        'CZM-02',
        { mappingCode: ' oms_test ' },
        1,
      ),
    );
    expect(result.node).toMatchObject({
      id: 'CZM-02',
      mappingCode: 'OMS_TEST',
      description: before.description,
      active: true,
      updatedBy: 'admin',
    });
    expect(query).toHaveBeenCalledWith(
      "SELECT set_config('ekipera.actor',$1,true)",
      ['admin'],
    );
    const writes = query.mock.calls
      .map(([sql]) => sql as string)
      .filter((sql) => /^(INSERT|UPDATE)/.test(sql));
    expect(writes).toHaveLength(2);
    expect(writes[0]).toContain('UPDATE workforce.work_order_resolutions');
  });
  it('pasif kayıt yeniden düzenlenebilir; aktiflik için üst kod açık olmalı', async () => {
    records.find((n) => n.id === 'ARZ-01')!.active = false;
    records.find((n) => n.id === 'SBP-01')!.active = false;
    await expect(
      run(() => service.update('causeCode', 'SBP-01', { isActive: true }, 1)),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    const edited = await run(() =>
      service.update('causeCode', 'SBP-01', { name: 'Pasif açıklama' }, 1),
    );
    expect(edited.node).toMatchObject({
      active: false,
      description: 'Pasif açıklama',
    });
  });
  it('pasifleştirme alt ağacı kapatır; yeniden açma sadece seçilen kaydı açar', async () => {
    const deactivated = await run(() =>
      service.mutate({ kind: 'edit', id: 'ARZ-01', isActive: false }, 1),
    );
    expect(deactivated.affectedFields).toEqual(expect.arrayContaining(fields));
    expect(records.find((n) => n.id === 'CZM-02')?.active).toBe(false);
    await run(() =>
      service.mutate({ kind: 'edit', id: 'ARZ-01', isActive: true }, 2),
    );
    expect(records.find((n) => n.id === 'ARZ-01')?.active).toBe(true);
    expect(records.find((n) => n.id === 'CZM-02')?.active).toBe(false);
  });
  it('koşullu unique indeks çakışması anlaşılır 409 olur', async () => {
    const original = query.getMockImplementation()!;
    query.mockImplementation((sql: string, args: unknown[]) => {
      if (sql.includes('RETURNING'))
        throw {
          code: '23505',
          constraint: 'UQ_work_order_reasons_active_mapping_code',
        };
      return original(sql, args);
    });
    await expect(
      run(() => service.update('reasonCode', 'ARZ-01', { isActive: true }, 1)),
    ).rejects.toMatchObject({
      error: {
        statusCode: 409,
        message: expect.stringContaining('başka bir aktif'),
      },
    });
  });
  it('iş emri seçenekleri aktif filtrelidir; Admin listesi pasifleri içerir', async () => {
    await service.children('causeCode', 'ARZ-01', { limit: 2, page: 2 });
    expect(
      query.mock.calls.find(([sql]) =>
        (sql as string).includes('COUNT(*)'),
      )?.[0],
    ).toContain('is_active = true');
    query.mockClear();
    await run(() =>
      service.children('causeCode', 'ARZ-01', { includeInactive: true }),
    );
    expect(
      query.mock.calls.find(([sql]) =>
        (sql as string).includes('COUNT(*)'),
      )?.[0],
    ).toContain('WHERE TRUE');
  });
  it('mapping sorgusu yalnız aktif kayıtlar için parametrelidir', async () => {
    records[0].mappingCode = 'OMS_ARZ_01';
    const result = await service.findActiveByMappingCode(
      ' oms_arz_01 ',
      'reasonCode',
    );
    expect(result).toHaveLength(1);
    expect(query.mock.calls[0][0]).toContain(
      'WHERE is_active = true AND mapping_code=$1',
    );
    expect(query.mock.calls[0][1]).toEqual(['OMS_ARZ_01']);
  });
  it('eski revizyon, seviye hatası ve sınır dışı sorgu yazma yapmaz', async () => {
    await expect(
      run(() => service.update('causeCode', 'ARZ-01', { name: 'Yanlış' }, 1)),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    await expect(
      run(() => service.mutate({ kind: 'delete', id: 'ARZ-01' }, 2)),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    await expect(
      service.children('reasonCode', undefined, { limit: 101 }),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(
      query.mock.calls.some(([sql]) => /^(INSERT|UPDATE)/.test(sql as string)),
    ).toBe(false);
  });
  it('eski katalog iş emirleri yeni mapping ile eşleştirilmez', async () => {
    records[0].mappingCode = 'OMS_ARZ_01';
    const results = await service.enrichOrders([
      { faultCodeVersion: 'edas-v2', reasonCode: 'ARZ-01' },
      { faultCodeVersion: 'legacy-v1', reasonCode: 'ARZ-01' },
    ]);
    expect(results[0]).toMatchObject({ reasonMappingCode: 'OMS_ARZ_01' });
    expect(results[1]).toMatchObject({ reasonMappingCode: null });
  });
});
