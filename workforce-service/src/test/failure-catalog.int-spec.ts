import {
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  describe,
  it,
  expect,
} from 'vitest';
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
  it('yeni dört seviyeli zinciri kaydeder; silme sonrası eski kaydı korur', async () => {
    let snapshot = await catalog.snapshot();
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
            parentId: index ? codes[index - 1] : null,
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
      run(() =>
        catalog.mutate(
          {
            kind: 'edit',
            id: 'ARZ-99',
            code: 'ARZ-98',
            description: 'Değiştir',
          },
          snapshot.revision,
        ),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    snapshot = await run(() =>
      catalog.mutate({ kind: 'delete', id: 'ARZ-99' }, snapshot.revision),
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
      (await catalog.snapshot()).nodes.find((x) => x.id === 'CZM-99')?.active,
    ).toBe(false);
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
