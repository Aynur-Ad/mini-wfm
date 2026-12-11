import { RenameCatalogCodeTables1796745600000 } from '../migrations/1796745600000-RenameCatalogCodeTables.js';
import {
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  describe,
  it,
  expect,
} from 'vitest';
import { SeparateCatalogChains1796734800000 } from '../migrations/1796734800000-SeparateCatalogChains.js';
import { FailureCatalogService } from '../work-orders/failure-catalog.service.js';
import { WorkOrdersService } from '../work-orders/work-orders.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { FailureAnalysisService } from '../reports/failure-analysis.service.js';
describe('Yönetilen katalog ve gerçek iş emri — PostgreSQL', () => {
  let db: PostgresTestDatabase | undefined,
    catalog: FailureCatalogService,
    orders: WorkOrdersService;
  let actor: { id: number; username: string; role: AccountRole };
  const run = <T>(fn: () => Promise<T>) =>
    requestContext.run({ correlationId: 'catalog-int', actor }, fn);
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    catalog = new FailureCatalogService(db.dataSource);
    orders = new WorkOrdersService(
      db.dataSource.getRepository(WorkOrder),
      undefined,
      catalog,
    );
  });
  beforeEach(async () => {
    const account = await db!.dataSource
      .getRepository(Account)
      .findOneByOrFail({ username: db!.initialAdmin.username });
    actor = {
      id: account.id,
      username: account.username,
      role: AccountRole.ADMIN,
    };
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });
  it('çözümden ve ortadan filtreler; bir filtre kaldırılınca seçenekler genişler', async () => {
    const roots = await catalog.children('rootCauseCode', undefined, {
      flexible: true,
      resolutionCode: 'CZM-02',
    });
    expect(roots.data.map((n) => n.code)).toEqual(['KNK-02']);
    const reasons = await catalog.children('reasonCode', undefined, {
      flexible: true,
      causeCode: 'SBP-01',
      resolutionCode: 'CZM-02',
    });
    expect(reasons.data.map((n) => n.code)).toEqual(['ARZ-01']);
    const wide = await catalog.children('rootCauseCode', undefined, {
      flexible: true,
    });
    expect(wide.total).toBeGreaterThan(roots.total);
    const empty = await catalog.children('rootCauseCode', undefined, {
      flexible: true,
      reasonCode: 'ARZ-02',
      resolutionCode: 'CZM-02',
    });
    expect(empty.total).toBe(0);
  });
  it('sırasız kısmi seçimleri kaydeder ve temizleme sırasında diğer seçimleri korur', async () => {
    const order = await run(() =>
      orders.create({
        title: 'Sırasız seçim',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        faultCodeVersion: 'edas-v2',
        resolutionCode: 'CZM-02',
      }),
    );
    expect(order.reasonCode).toBeNull();
    expect(order.resolutionCode).toBe('CZM-02');
    const updated = await run(() =>
      orders.update(order.id, {
        id: order.id,
        version: order.version,
        rootCauseCode: 'KNK-02',
        causeCode: 'SBP-01',
      }),
    );
    const cleared = await run(() =>
      orders.update(order.id, {
        id: order.id,
        version: updated.version,
        causeCode: null,
      }),
    );
    expect(cleared).toMatchObject({
      causeCode: null,
      rootCauseCode: 'KNK-02',
      resolutionCode: 'CZM-02',
    });
    await expect(
      run(() =>
        orders.update(order.id, {
          id: order.id,
          version: cleared.version,
          causeCode: 'SBP-05',
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
  it('aynı kodu farklı zincirlerde tekrar kullanır; tüm üst seçimlerle filtreler ve yalnız hedef bağlantıyı kaldırır', async () => {
    const cause = (await catalog.lookup(['SBP-01']))[0];
    const root = (await catalog.lookup(['KNK-01']))[0];
    const resolution = (await catalog.lookup(['CZM-02']))[0];
    const mutate = async (
      action: Parameters<FailureCatalogService['mutate']>[0],
    ) =>
      run(async () =>
        catalog.mutate(action, (await catalog.metadata()).revision),
      );
    await mutate({
      kind: 'link',
      field: 'causeCode',
      id: cause.id,
      context: { reasonCode: 'ARZ-02' },
    });
    await mutate({
      kind: 'link',
      field: 'rootCauseCode',
      id: root.id,
      context: { reasonCode: 'ARZ-02', causeCode: 'SBP-01' },
    });
    await mutate({
      kind: 'link',
      field: 'resolutionCode',
      id: resolution.id,
      context: {
        reasonCode: 'ARZ-02',
        causeCode: 'SBP-01',
        rootCauseCode: 'KNK-01',
      },
    });
    expect(
      (
        await catalog.children('resolutionCode', 'KNK-01', {
          reasonCode: 'ARZ-01',
          causeCode: 'SBP-01',
        })
      ).data.map((n) => n.code),
    ).toEqual(['CZM-01']);
    expect(
      (
        await catalog.children('resolutionCode', 'KNK-01', {
          reasonCode: 'ARZ-02',
          causeCode: 'SBP-01',
        })
      ).data.map((n) => n.code),
    ).toEqual(['CZM-02']);
    expect(await catalog.lookup(['SBP-01'])).toHaveLength(1);
    await expect(
      run(() =>
        orders.create({
          title: 'Çapraz zincir',
          dueAt: new Date(Date.now() + 86400000).toISOString(),
          faultCodeVersion: 'edas-v2',
          reasonCode: 'ARZ-02',
          causeCode: 'SBP-01',
          rootCauseCode: 'KNK-01',
          resolutionCode: 'CZM-01',
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    await mutate({
      kind: 'unlink',
      field: 'causeCode',
      id: cause.id,
      context: { reasonCode: 'ARZ-02' },
    });
    expect(
      (await catalog.children('causeCode', 'ARZ-02')).data.some(
        (n) => n.code === 'SBP-01',
      ),
    ).toBe(false);
    expect(
      (await catalog.children('causeCode', 'ARZ-01')).data.some(
        (n) => n.code === 'SBP-01',
      ),
    ).toBe(true);
    expect((await catalog.lookup(['SBP-01']))[0].active).toBe(true);
  });
  it('veritabanında kimlikler otomatik sayısaldır ve eski üst kod kolonları kaldırılmıştır', async () => {
    const rows = await db!.dataSource.query(
      `SELECT table_name,column_name,data_type,is_identity FROM information_schema.columns WHERE table_schema='workforce' AND table_name IN ('reason_code','cause_code','root_cause_code','solution_code','catalog_filter')`,
    );
    for (const row of rows.filter(
      (r: { column_name: string }) => r.column_name === 'id',
    ))
      expect(row).toMatchObject({ data_type: 'integer', is_identity: 'YES' });
    expect(
      rows.filter(
        (r: { table_name: string; column_name: string }) =>
          r.table_name !== 'catalog_filter' &&
          ['reason_id', 'cause_id', 'root_cause_id'].includes(r.column_name),
      ),
    ).toHaveLength(0);
    expect(
      await db!.dataSource.query(
        'SELECT * FROM workforce.catalog_metadata WHERE id=1',
      ),
    ).toHaveLength(1);
  });
  it('tablo adları ileri ve geri değiştirilirken kimlikler, zincirler ve otomatik ID korunur', async () => {
    const runner = db!.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    const migration = new RenameCatalogCodeTables1796745600000();
    try {
      const [before] = await runner.query(`SELECT
        (SELECT jsonb_agg(t ORDER BY id) FROM workforce.catalog_filter t) AS chains,
        (SELECT jsonb_agg(t ORDER BY id) FROM workforce.reason_code t) AS reasons,
        (SELECT jsonb_agg(t ORDER BY id) FROM workforce.solution_code t) AS solutions`);
      await migration.down(runner);
      expect(
        (
          await runner.query(
            'SELECT id FROM workforce.work_order_reasons ORDER BY id',
          )
        ).map((row: { id: number }) => row.id),
      ).toEqual(before.reasons.map((row: { id: number }) => row.id));
      await migration.up(runner);
      const [after] = await runner.query(`SELECT
        (SELECT jsonb_agg(t ORDER BY id) FROM workforce.catalog_filter t) AS chains,
        (SELECT jsonb_agg(t ORDER BY id) FROM workforce.reason_code t) AS reasons,
        (SELECT jsonb_agg(t ORDER BY id) FROM workforce.solution_code t) AS solutions`);
      expect(after).toEqual(before);
      const references = await runner.query(
        `SELECT confrelid::regclass::text AS target FROM pg_constraint WHERE conrelid='workforce.catalog_filter'::regclass AND contype='f' ORDER BY target`,
      );
      expect(references.map((row: { target: string }) => row.target)).toEqual([
        'workforce.cause_code',
        'workforce.reason_code',
        'workforce.root_cause_code',
        'workforce.solution_code',
      ]);
      const [created] = await runner.query(
        `INSERT INTO workforce.reason_code(code,name,name_en) VALUES('ARZ-Z9','Migration testi','Migration test') RETURNING id`,
      );
      expect(Number.isInteger(created.id)).toBe(true);
      expect(created.id).toBeGreaterThan(
        Math.max(...before.reasons.map((row: { id: number }) => row.id)),
      );
      await runner.query(
        'INSERT INTO workforce.catalog_filter(reason_id) VALUES($1)',
        [created.id],
      );
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });
  it('yeni dört seviyeli zinciri kaydeder; silme sonrası eski kaydı korur', async () => {
    let snapshot: { revision: number } = await catalog.metadata();
    const fields = [
        'reasonCode',
        'causeCode',
        'rootCauseCode',
        'resolutionCode',
      ] as const,
      codes = ['ARZ-99', 'SBP-99', 'KNK-99', 'CZM-99'];
    for (const [index, field] of fields.entries())
      snapshot = await run(() =>
        catalog.mutate(
          {
            kind: 'add',
            field,
            context: Object.fromEntries(
              fields.slice(0, index).map((f, i) => [f, codes[i]]),
            ),
            code: codes[index],
            description: 'Özel kod ' + index,
          },
          snapshot.revision,
        ),
      );
    const input = {
      title: 'Özel katalog işi',
      dueAt: new Date(Date.now() + 86400000).toISOString(),
      faultCodeVersion: 'edas-v2' as const,
      reasonCode: codes[0],
      causeCode: codes[1],
      rootCauseCode: codes[2],
      resolutionCode: codes[3],
    };
    const order = await run(() => orders.create(input));
    expect(order.resolutionCode).toBe('CZM-99');
    await expect(
      run(async () =>
        catalog.mutate(
          {
            kind: 'edit',
            field: 'reasonCode',
            id: (await catalog.lookup(['ARZ-99']))[0].id,
            code: 'ARZ-98',
            description: 'Değiştir',
          },
          snapshot.revision,
        ),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    snapshot = await run(async () =>
      catalog.mutate(
        {
          kind: 'delete',
          field: 'reasonCode',
          id: (await catalog.lookup(['ARZ-99']))[0].id,
        },
        snapshot.revision,
      ),
    );
    await expect(run(() => orders.create(input))).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
    expect(
      await orders.update(order.id, {
        id: order.id,
        version: 1,
        title: 'Başlık değişti',
      }),
    ).toMatchObject({ reasonCode: 'ARZ-99', resolutionCode: 'CZM-99' });
    expect(
      (await catalog.snapshot()).nodes.find((x) => x.code === 'CZM-99')?.active,
    ).toBe(true);
  });
  it('eşzamanlı iki katalog yazımından yalnız biri aynı revision ile başarılı olur', async () => {
    const snapshot = await catalog.snapshot();
    const results = await Promise.allSettled(
      ['ARZ-98', 'ARZ-99'].map((code) =>
        run(() =>
          catalog.mutate(
            {
              kind: 'add',
              field: 'reasonCode',
              parentId: null,
              code,
              description: 'Yeni',
            },
            snapshot.revision,
          ),
        ),
      ),
    );
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((x) => x.status === 'rejected')).toHaveLength(1);
  });
  it('parçalı sorgu yalnız seçilen dalı sayfalar, migration özel ve arşivli kodları korur', async () => {
    let revision = (await catalog.metadata()).revision;
    const added = await run(() =>
      catalog.mutate(
        {
          kind: 'add',
          field: 'causeCode',
          parentId: 'ARZ-01',
          code: 'SBP-ZZ',
          description: 'İzolasyon Testi',
        },
        revision,
      ),
    );
    revision = added.revision;
    await run(() =>
      catalog.mutate(
        { kind: 'delete', field: 'causeCode', id: added.node!.id },
        revision,
      ),
    );
    const first = await catalog.children('causeCode', 'ARZ-01', {
      page: 1,
      limit: 2,
    });
    const second = await catalog.children('causeCode', 'ARZ-01', {
      page: 2,
      limit: 2,
    });
    expect(first.total).toBe(4);
    expect(new Set([...first.data, ...second.data].map((n) => n.id)).size).toBe(
      4,
    );
    expect(
      [...first.data, ...second.data].every((n) => typeof n.id === 'number'),
    ).toBe(true);
    const migration = new SeparateCatalogChains1796734800000();
    const runner = db!.dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const [before] = await runner.query(
        "SELECT mapping_code FROM workforce.cause_code WHERE code='SBP-ZZ'",
      );
      const rename = new RenameCatalogCodeTables1796745600000();
      await rename.down(runner);
      await migration.down(runner);
      await migration.up(runner);
      await rename.up(runner);
      const [restored] = await runner.query(
        "SELECT * FROM workforce.cause_code WHERE code='SBP-ZZ'",
      );
      expect(restored).toMatchObject({
        is_active: false,
        name: 'İzolasyon Testi',
        mapping_code: before.mapping_code,
      });
      await runner.commitTransaction();
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  });
  it.each([
    ['reasonCode', 'ARZ-01', 'ARZ-02', 'reason_code'],
    ['causeCode', 'SBP-01', 'SBP-02', 'cause_code'],
    ['rootCauseCode', 'KNK-01', 'KNK-02', 'root_cause_code'],
    ['resolutionCode', 'CZM-01', 'CZM-02', 'solution_code'],
  ] as const)(
    '%s: aktif tekilliği, pasifte serbest kalma ve yeniden aktivasyon kontrolü',
    async (field, first, second, table) => {
      let revision = (await catalog.metadata()).revision;
      const update = async (
        id: string,
        patch: Parameters<FailureCatalogService['update']>[2],
      ) => {
        const result = await run(async () =>
          catalog.update(
            field,
            (await catalog.lookup([id]))[0].id,
            patch,
            revision,
          ),
        );
        revision = result.revision;
        return result;
      };
      const a = await update(first, { mappingCode: '  oms_test  ' });
      expect(a.node).toMatchObject({
        mappingCode: 'OMS_TEST',
        updatedBy: actor.username,
        active: true,
      });
      expect(a.node?.updatedAt).toBeTruthy();
      await expect(
        update(second, { mappingCode: 'oms_test' }),
      ).rejects.toMatchObject({ error: { statusCode: 409 } });
      await update(first, { isActive: false });
      await update(second, { mappingCode: 'OMS_TEST' });
      await expect(update(first, { isActive: true })).rejects.toMatchObject({
        error: { statusCode: 409 },
      });
      expect((await catalog.lookup([first]))[0].active).toBe(false);
      await update(first, { isActive: true, mappingCode: '' });
      expect((await catalog.lookup([first]))[0].mappingCode).toBeNull();
      expect(
        (await catalog.findActiveByMappingCode(' oms_test ', field)).map(
          (n) => n.code,
        ),
      ).toEqual([second]);
      // The partial unique index protects writes outside the application too.
      await update(first, { isActive: false, mappingCode: 'OMS_TEST' });
      await expect(
        db!.dataSource.query(
          `UPDATE workforce.${table} SET is_active=true WHERE code=$1`,
          [first],
        ),
      ).rejects.toMatchObject({ code: '23505' });
    },
  );
  it('DB trigger normalizasyonu ve audit alanlarını doğrudan SQL güncellemesinde de uygular', async () => {
    const [[row]] = await db!.dataSource.query(
      `UPDATE workforce.reason_code SET mapping_code='  oms_db  ',updated_at='2000-01-01',updated_by='sahte' WHERE code='ARZ-01' RETURNING mapping_code,updated_at,updated_by`,
    );
    expect(row.mapping_code).toBe('OMS_DB');
    expect(row.updated_by).toBeNull();
    expect(new Date(row.updated_at).getUTCFullYear()).toBeGreaterThan(2000);
  });
  it('çalışma süresini geçmişten hesaplar; tarih ve ekip filtrelerini uygular', async () => {
    const order = await run(() =>
      orders.create({
        title: 'Süre testi',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        faultCodeVersion: 'edas-v2',
        reasonCode: 'ARZ-01',
      }),
    );
    await db!.dataSource.query(
      "UPDATE workforce.work_order SET status='COMPLETED' WHERE id=$1",
      [order.id],
    );
    const now = new Date(),
      start = new Date(now.getTime() - 90 * 60000);
    await db!.dataSource.query(
      `INSERT INTO workforce.work_order_status_history(work_order_id,from_status,to_status,changed_by_id,changed_at) VALUES ($1,'ASSIGNED','IN_PROGRESS',$2,$3),($1,'IN_PROGRESS','COMPLETED',$2,$4)`,
      [order.id, actor.id, start, now],
    );
    const service = new FailureAnalysisService(db!.dataSource),
      rows = await service.analyze();
    expect(rows[0]).toMatchObject({
      count: 1,
      timedCount: 1,
      averageMinutes: 90,
    });
    expect(
      await service.analyze({
        from: '2000-01-01T00:00:00Z',
        to: '2000-02-01T00:00:00Z',
      }),
    ).toEqual([]);
  });
});
