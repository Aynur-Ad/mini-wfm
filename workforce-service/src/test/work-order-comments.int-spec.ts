import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  it,
  expect,
  vi,
} from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { CommentsService } from '../work-orders/comments.service.js';
import { WorkOrdersService } from '../work-orders/work-orders.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { Account } from '../accounts/entities/account.entity.js';
import { WorkOrderComment } from '../work-orders/entities/work-order-comment.entity.js';
import type { WorkOrderEventsPublisher } from '../work-orders/events/work-order-events.publisher.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
describe('MWFM-61 gerçek PostgreSQL', () => {
  let db: PostgresTestDatabase;
  let service: CommentsService;
  let orders: WorkOrdersService;
  let actor: { id: number; username: string; role: AccountRole };
  const events = { publish: vi.fn(async () => {}) };
  const run = <T>(fn: () => T) =>
    requestContext.run({ actor, correlationId: 'comments-int' }, fn);
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    const admin = await db.dataSource
      .getRepository(Account)
      .findOneByOrFail({ username: db.initialAdmin.username });
    actor = { id: admin.id, username: admin.username, role: admin.role };
    orders = new WorkOrdersService(db.dataSource.getRepository(WorkOrder));
    service = new CommentsService(
      db.dataSource,
      events as unknown as WorkOrderEventsPublisher,
    );
  });
  afterEach(async () => {
    await db?.clean();
    vi.clearAllMocks();
  });
  afterAll(async () => {
    await db?.stop();
  });
  it('create, sıralı sayfalama, düzenleme, alt kaynak kontrolü, silme', async () => {
    const order = await run(() =>
      orders.create({ title: 'Yorum testi', dueAt: '2099-01-01T12:00:00Z' }),
    );
    const first = await run(() => service.create(order.id, '  ilk  '));
    const second = await run(() => service.create(order.id, 'ikinci'));
    expect(first).toMatchObject({
      body: 'ilk',
      authorName: actor.username,
      edited: false,
    });
    expect(await service.list(order.id, 1, 1)).toMatchObject({
      total: 2,
      data: [{ id: first.id }],
    });
    expect(await service.list(order.id, 2, 1)).toMatchObject({
      data: [{ id: second.id }],
    });
    expect(
      await run(() => service.change(order.id, first.id, 'update', 'yeni')),
    ).toMatchObject({ edited: true, body: 'yeni' });
    await expect(
      run(() => service.change(order.id + 1, first.id, 'delete')),
    ).rejects.toMatchObject({ error: { statusCode: 404 } });
    await run(() => service.change(order.id, first.id, 'delete'));
    expect((await service.list(order.id)).total).toBe(1);
    expect(events.publish).toHaveBeenCalledWith(
      'workOrderCommented',
      expect.objectContaining({ recipientAccountIds: [] }),
    );
  });
  it('yorum migration geri/ileri ve FK kuralları', async () => {
    await expect(
      db.dataSource.query(
        "INSERT INTO workforce.work_order_comment(work_order_id,author_id,body) VALUES(-1,$1,'x')",
        [actor.id],
      ),
    ).rejects.toThrow();
    const { CreateWorkOrderComment1797240000000 } =
      await import('../migrations/1797240000000-CreateWorkOrderComment.js');
    const migration = new CreateWorkOrderComment1797240000000();
    const runner = db.dataSource.createQueryRunner();
    try {
      await migration.down(runner);
      await migration.up(runner);
    } finally {
      await runner.release();
    }
    expect(await db.dataSource.getRepository(WorkOrderComment).count()).toBe(0);
  });
});
