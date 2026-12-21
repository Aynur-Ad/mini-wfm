import { describe, it, expect, vi, afterEach } from 'vitest';
import type { DataSource } from 'typeorm';
import { CommentsService } from './comments.service.js';
import type { WorkOrderEventsPublisher } from './events/work-order-events.publisher.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
const actor = { id: 1, username: 'author', role: AccountRole.PLANNER };
function setup(createdById = 1) {
  const now = new Date('2026-12-14T10:00:00Z');
  const comment = {
    id: 3,
    workOrderId: 2,
    authorId: 1,
    body: 'yorum',
    createdAt: now,
    updatedAt: now,
    author: { username: 'author' },
  };
  const repo = {
    create: vi.fn((v) => v),
    save: vi.fn(async (v) => ({ ...comment, ...v })),
    findOneOrFail: vi.fn(async () => comment),
    findOne: vi.fn(async () => comment),
    remove: vi.fn(),
  };
  let committed = false;
  const source = {
    transaction: vi.fn(async (fn: (m: unknown) => unknown) => {
      const result = await fn({
        query: vi.fn(),
        getRepository: (entity: { name: string }) =>
          entity.name === 'WorkOrder'
            ? {
                findOne: async () => ({
                  id: 2,
                  code: 'IE-2026-00002',
                  createdById,
                  status: 'OPEN',
                  teamId: null,
                }),
              }
            : repo,
      });
      committed = true;
      return result;
    }),
  };
  const events = {
    publish: vi.fn(async () => {
      expect(committed).toBe(true);
    }),
  };
  return {
    repo,
    events,
    service: new CommentsService(
      source as unknown as DataSource,
      events as unknown as WorkOrderEventsPublisher,
    ),
  };
}
afterEach(() => vi.useRealTimers());
describe('yorum kaydı ve olay', () => {
  it('kendi iş emrinde bildirim alıcısı yok; olay commit sonrası', async () => {
    const s = setup();
    const result = await requestContext.run(
      { actor, correlationId: 'test' },
      () => s.service.create(2, ' yorum '),
    );
    expect(result).toMatchObject({ edited: false, authorName: 'author' });
    expect(s.events.publish).toHaveBeenCalledWith(
      'workOrderCommented',
      expect.objectContaining({ recipientAccountIds: [], authorAccountId: 1 }),
    );
  });
  it('oluşturan başka hesapsa yalnız ona bildirim', async () => {
    const s = setup(8);
    await requestContext.run({ actor, correlationId: 'test' }, () =>
      s.service.create(2, 'yorum'),
    );
    expect(s.events.publish).toHaveBeenCalledWith(
      'workOrderCommented',
      expect.objectContaining({ recipientAccountIds: [8] }),
    );
  });
  it('viewer yorum oluşturamaz', async () => {
    const s = setup();
    await expect(
      requestContext.run(
        {
          actor: { ...actor, role: AccountRole.VIEWER },
          correlationId: 'test',
        },
        () => s.service.create(2, 'yorum'),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 403 } });
    expect(s.repo.save).not.toHaveBeenCalled();
  });
  it('yanlış iş emrine ait yorum 404', async () => {
    const s = setup();
    s.repo.findOne.mockResolvedValue(null as never);
    await expect(
      requestContext.run({ actor, correlationId: 'test' }, () =>
        s.service.change(99, 3, 'delete'),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 404 } });
    expect(s.repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 3, workOrderId: 99 } }),
    );
  });
  it.each(['10:10:00', '10:15:00'])(
    '%s düzenleme edited true döner',
    async (time) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(`2026-12-14T${time}Z`));
      const s = setup();
      s.repo.save.mockImplementation(async (v) => {
        s.repo.findOneOrFail.mockResolvedValue({
          ...v,
          author: { username: 'author' },
        });
        return v;
      });
      const result = await requestContext.run(
        { actor, correlationId: 'test' },
        () => s.service.change(2, 3, 'update', 'değişti'),
      );
      expect(result).toMatchObject({ body: 'değişti', edited: true });
    },
  );
});
