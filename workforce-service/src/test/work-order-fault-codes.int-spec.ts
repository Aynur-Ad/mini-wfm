import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { WorkOrdersService } from '../work-orders/work-orders.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { WorkOrderStatus as S } from '../work-orders/work-order.enums.js';
import { Account } from '../accounts/entities/account.entity.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';

describe('Arıza kodları — gerçek PostgreSQL', () => {
  let db: PostgresTestDatabase | undefined, service: WorkOrdersService;
  let actor: { id: number; username: string; role: AccountRole };
  const run = <T>(work: () => Promise<T>) =>
    requestContext.run({ correlationId: 'fault-codes-int', actor }, work);
  const codes = {
    reasonCode: 'ARZ-01',
    causeCode: 'SBP-04',
    rootCauseCode: 'KNK-02',
    resolutionCode: 'CZM-05',
  };
  const create = (extra: object = {}) =>
    run(() =>
      service.create({
        title: 'Şebeke bakımı',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        ...extra,
      }),
    );
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    service = new WorkOrdersService(db.dataSource.getRepository(WorkOrder));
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
  it('oluşturma, PATCH, GET ve liste yanıtlarında kodları korur; null ile temizler', async () => {
    const order = await create(codes);
    expect(order).toMatchObject(codes);
    expect(await service.findOne(order.id)).toMatchObject(codes);
    expect((await service.findAll()).data[0]).toMatchObject(codes);
    const updated = await service.update(order.id, {
      id: order.id,
      version: 1,
      causeCode: null,
    });
    expect(updated).toMatchObject({ ...codes, causeCode: null, version: 2 });
  });
  it('eski kayıtları null ile koruyan migration ileri/geri çalışır', async () => {
    const order = await create();
    await db!.dataSource.undoLastMigration();
    const rows = await db!.dataSource.query(
      'SELECT id FROM workforce.work_order WHERE id=$1',
      [order.id],
    );
    expect(rows).toHaveLength(1);
    await db!.dataSource.runMigrations();
    expect(await service.findOne(order.id)).toMatchObject({
      reasonCode: null,
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
    });
  });
  it('eksik kodlarla kapanmaz, kodlar kaydedilince kapanır', async () => {
    const order = await create();
    await db!.dataSource
      .getRepository(WorkOrder)
      .update(order.id, { status: S.IN_PROGRESS });
    const complete = (version: number) =>
      run(() =>
        service.changeStatus(order.id, {
          id: order.id,
          version,
          expectedStatus: S.IN_PROGRESS,
          status: S.COMPLETED,
        }),
      );
    await expect(complete(2)).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
    const saved = await service.update(order.id, {
      id: order.id,
      version: 2,
      faultCodeVersion: 'edas-v2',
      reasonCode: 'ARZ-01',
      causeCode: 'SBP-01',
      rootCauseCode: 'KNK-02',
      resolutionCode: 'CZM-02',
    });
    expect((await complete(saved.version)).status).toBe(S.COMPLETED);
  });
  it('veritabanı bilinmeyen katalog değerlerini reddeder', async () => {
    const order = await create();
    await expect(
      db!.dataSource.query(
        'UPDATE workforce.work_order SET resolution_code=$1 WHERE id=$2',
        ['CZM-04', order.id],
      ),
    ).rejects.toMatchObject({ driverError: { code: '23514' } });
  });
  it('eşzamanlı kod güncellemesinden önceki sürümle tamamlama 409 döner', async () => {
    const order = await create(codes);
    await db!.dataSource
      .getRepository(WorkOrder)
      .update(order.id, { status: S.IN_PROGRESS });
    await service.update(order.id, {
      id: order.id,
      version: 2,
      resolutionCode: null,
    });
    await expect(
      run(() =>
        service.changeStatus(order.id, {
          id: order.id,
          version: 2,
          expectedStatus: S.IN_PROGRESS,
          status: S.COMPLETED,
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
  });
  it('v2 zincirini uçtan uca saklar ve eski anlamdaki kayıtları yeniden etiketlemez', async () => {
    const old = await create({ ...codes, reasonCode: 'ARZ-02' });
    expect(old.faultCodeVersion).toBe('legacy-v1');
    const modern = await create({
      faultCodeVersion: 'edas-v2',
      reasonCode: 'ARZ-08',
      causeCode: 'SBP-32',
      rootCauseCode: 'KNK-96',
      resolutionCode: 'CZM-96',
    });
    expect(await service.findOne(modern.id)).toMatchObject({
      faultCodeVersion: 'edas-v2',
      resolutionCode: 'CZM-96',
    });
    expect(await service.findOne(old.id)).toMatchObject({
      faultCodeVersion: 'legacy-v1',
      reasonCode: 'ARZ-02',
    });
    await expect(
      service.update(modern.id, {
        id: modern.id,
        version: 1,
        reasonCode: 'ARZ-01',
      }),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
  it('v2 kayıt için eksik kapanış kodlarını ve yanlış çocukları reddeder', async () => {
    const order = await create({
      faultCodeVersion: 'edas-v2',
      reasonCode: 'ARZ-01',
    });
    await db!.dataSource
      .getRepository(WorkOrder)
      .update(order.id, { status: S.IN_PROGRESS });
    await expect(
      run(() =>
        service.changeStatus(order.id, {
          id: order.id,
          version: 2,
          expectedStatus: S.IN_PROGRESS,
          status: S.COMPLETED,
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    await expect(
      service.update(order.id, {
        id: order.id,
        version: 2,
        causeCode: 'SBP-32',
      }),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
});
