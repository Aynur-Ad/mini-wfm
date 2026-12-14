import { afterAll, afterEach, beforeAll, describe, it, expect } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { AttachmentsService } from '../work-orders/attachments.service.js';
import { AttachmentStorage } from '../work-orders/attachment-storage.js';
import { WorkOrdersService } from '../work-orders/work-orders.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
describe('MWFM-62 gerçek PostgreSQL ve disk', () => {
  let db: PostgresTestDatabase;
  let directory: string;
  let service: AttachmentsService;
  let orders: WorkOrdersService;
  let actor: { id: number; username: string; role: AccountRole };
  const run = <T>(fn: () => T) =>
    requestContext.run({ actor, correlationId: 'attachments-int' }, fn);
  const file = {
    originalName: '../../etc/passwd.png',
    mimeType: 'image/png',
    content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64'),
  };
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    directory = await mkdtemp(join(tmpdir(), 'attachments-int-'));
    const admin = await db.dataSource
      .getRepository(Account)
      .findOneByOrFail({ username: db.initialAdmin.username });
    actor = { id: admin.id, username: admin.username, role: admin.role };
    const storage = new AttachmentStorage(
      new ConfigService({ ATTACHMENT_DIRECTORY: directory }),
    );
    await storage.onModuleInit();
    service = new AttachmentsService(db.dataSource, storage);
    orders = new WorkOrdersService(db.dataSource.getRepository(WorkOrder));
  });
  afterEach(async () => {
    await db?.dataSource.query('DELETE FROM workforce.work_order_attachment');
    if (directory) {
      for (const name of await readdir(directory))
        await rm(join(directory, name));
    }
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
    if (directory) await rm(directory, { recursive: true, force: true });
  });
  it('yükle/listele/indir/sil; UUID dosyalar ve alt kaynak 404', async () => {
    const order = await run(() =>
      orders.create({ title: 'Ek testi', dueAt: '2099-01-01T12:00:00Z' }),
    );
    const attachment = await run(() =>
      service.create({ ...file, workOrderId: order.id }),
    );
    expect(await readdir(directory)).toEqual([
      expect.stringMatching(/^[a-f0-9-]{36}$/),
    ]);
    expect(await service.list(order.id)).toHaveLength(1);
    expect(await service.download(order.id, attachment.id)).toMatchObject({
      content: file.content,
      mimeType: file.mimeType,
    });
    await expect(
      service.download(order.id + 1, attachment.id),
    ).rejects.toMatchObject({ error: { statusCode: 404 } });
    await run(() => service.remove(order.id, attachment.id));
    expect(await readdir(directory)).toEqual([]);
    expect(await service.list(order.id)).toEqual([]);
  });
  it('paralel 11 yüklemenin yalnızca 10 tanesi başarılı', async () => {
    const order = await run(() =>
      orders.create({
        title: 'Paralel ek testi',
        dueAt: '2099-01-01T12:00:00Z',
      }),
    );
    const results = await Promise.allSettled(
      Array.from({ length: 11 }, () =>
        run(() => service.create({ ...file, workOrderId: order.id })),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(10);
    expect(results.filter((r) => r.status === 'rejected')).toEqual([
      expect.objectContaining({
        reason: expect.objectContaining({
          error: expect.objectContaining({ statusCode: 409 }),
        }),
      }),
    ]);
    expect(await readdir(directory)).toHaveLength(10);
    expect(await service.list(order.id)).toHaveLength(10);
  });
});
