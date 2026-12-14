import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { NotificationsService } from './notifications.service.js';
import type { Notification } from './notification.entity.js';
import { event } from '../test/test-event.js';
const overdueEvent = { ...event, fromStatus: 'ASSIGNED' };
function setup() {
  const values = vi.fn().mockReturnThis(),
    execute = vi.fn().mockResolvedValue({});
  const builder = {
    insert: vi.fn().mockReturnThis(),
    into: vi.fn().mockReturnThis(),
    values,
    orIgnore: vi.fn().mockReturnThis(),
    execute,
  };
  const query = vi.fn().mockResolvedValue([{ event_id: event.eventId }]);
  const manager = {
    query,
    getRepository: () => ({ createQueryBuilder: () => builder }),
  };
  const transaction = vi.fn(async (work: (m: typeof manager) => unknown) =>
    work(manager),
  );
  const repository = {
    manager: { transaction },
    findAndCount: vi.fn().mockResolvedValue([[], 0]),
  };
  return {
    service: new NotificationsService(
      repository as unknown as Repository<Notification>,
    ),
    values,
    execute,
    query,
    transaction,
    repository,
  };
}
describe('Bildirim kayıtları', () => {
  it('alıcıları tekrarsız seçer ve tüm kayıtları transaction içinde yazar', async () => {
    const s = setup();
    await s.service.handleAssigned(event);
    expect(s.transaction).toHaveBeenCalledOnce();
    expect(
      s.values.mock.calls[0][0].map((row: Notification) => row.workforceUserId),
    ).toEqual([3, 4]);
  });
  it('aynı olay ikinci kez geldiğinde yeni kayıt oluşturmaz', async () => {
    const s = setup();
    await s.service.handleAssigned(event);
    s.query.mockResolvedValue([]);
    await s.service.handleAssigned(event);
    expect(s.execute).toHaveBeenCalledOnce();
  });
  it('geçersiz alıcı veritabanına ulaşmaz', async () => {
    const s = setup();
    await expect(
      s.service.handleAssigned({ ...event, workforceUserIds: [0] }),
    ).rejects.toThrow();
    expect(s.transaction).not.toHaveBeenCalled();
  });
  it('kayıt hatasını rollback için transaction dışına taşır', async () => {
    const s = setup();
    s.execute.mockRejectedValue(new Error('db down'));
    await expect(s.service.handleAssigned(event)).rejects.toThrow('db down');
  });
  it('P2 biçiminde sayfalı, filtreli ve en yeni önce listeler', async () => {
    const s = setup();
    expect(
      await s.service.findAll({ workforceUserId: 3, page: 2, limit: 5 }),
    ).toEqual({ data: [], total: 0, page: 2, limit: 5 });
    expect(s.repository.findAndCount).toHaveBeenCalledWith({
      where: { workforceUserId: 3 },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: 5,
      take: 5,
    });
  });
  it.each([
    { workforceUserId: 0 },
    { workforceUserId: 3, page: 0 },
    { workforceUserId: 3, limit: 101 },
  ])('geçersiz sorguyu 400 ile reddeder: %o', async (query) => {
    await expect(setup().service.findAll(query)).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
  });
  it('gecikme olayı aktif alıcılar için doğru başlık/type ile yazılır, tekrar teslim çoğaltmaz', async () => {
    const s = setup();
    await s.service.handleOverdue(overdueEvent);
    expect(s.values.mock.calls[0][0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'workOrderOverdue',
          title: 'İş emri gecikti',
          workforceUserId: 3,
        }),
        expect.objectContaining({ workforceUserId: 4 }),
      ]),
    );
    s.query.mockResolvedValue([]);
    await s.service.handleOverdue(overdueEvent);
    expect(s.execute).toHaveBeenCalledOnce();
  });
  it.each(['COMPLETED', 'CANCELLED'])(
    'kapanmış %s gecikme olayını reddeder',
    async (status) => {
      const s = setup();
      await expect(
        s.service.handleOverdue({
          ...event,
          fromStatus: status,
          toStatus: status,
        }),
      ).rejects.toThrow();
      expect(s.transaction).not.toHaveBeenCalled();
    },
  );
  it('tür ve tarih aralığını sayfalama öncesinde sunucuda filtreler', async () => {
    const s = setup();
    await s.service.findAll({
      workforceUserId: 3,
      type: 'workOrderOverdue',
      from: '2026-12-01T00:00:00Z',
      to: '2026-12-02T00:00:00Z',
    });
    expect(s.repository.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          workforceUserId: 3,
          type: 'workOrderOverdue',
          createdAt: expect.any(Object),
        }),
      }),
    );
  });
  it.each([
    { type: 'unknown' },
    { from: 'invalid' },
    { from: '2026-12-02', to: '2026-12-01' },
  ])('geçersiz bildirim filtresi reddedilir: %j', async (filter) => {
    await expect(
      setup().service.findAll({ workforceUserId: 3, ...filter }),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
  });
});

describe('Hesap alıcıları — mevcut personel bildirimi korunur', () => {
  it('yalnız hesap alıcısı olsa da kaydeder; tekrar eden hesap IDlerini teke indirir', async () => {
    const s = setup();
    await s.service.handleOverdue({
      ...overdueEvent,
      workforceUserIds: [],
      recipientAccountIds: [2, 2, 3],
    });
    expect(
      s.values.mock.calls[0][0].map((row: Notification) => row.accountId),
    ).toEqual([2, 3]);
    expect(s.values.mock.calls[0][0][0]).toMatchObject({
      entityType: 'WORK_ORDER',
      entityId: event.workOrderId,
    });
  });
  it('personel ve hesap aynı sayısal IDde farklı alıcılardır', async () => {
    const s = setup();
    await s.service.handleOverdue({
      ...overdueEvent,
      workforceUserIds: [3],
      recipientAccountIds: [3],
    });
    expect(s.values.mock.calls[0][0]).toHaveLength(2);
  });
  it('geçersiz hesap IDsi transaction açılmadan reddedilir', async () => {
    const s = setup();
    await expect(
      s.service.handleOverdue({ ...overdueEvent, recipientAccountIds: [0] }),
    ).rejects.toThrow();
    expect(s.transaction).not.toHaveBeenCalled();
  });
});

describe('MWFM-61 yorum bildirimi', () => {
  it('yorum yazan hesabı alıcıdan çıkarır', async () => {
    const s = setup();
    await s.service.handleCommented({
      ...event,
      fromStatus: event.toStatus,
      commentId: 7,
      authorAccountId: 9,
      recipientAccountIds: [9, 10, 10],
    });
    expect(s.values).toHaveBeenCalledWith([
      expect.objectContaining({ accountId: 10, type: 'workOrderCommented' }),
    ]);
  });
  it('kendi yorumuna bildirim oluşturmaz', async () => {
    const s = setup();
    await s.service.handleCommented({
      ...event,
      fromStatus: event.toStatus,
      commentId: 7,
      authorAccountId: 9,
      recipientAccountIds: [9],
    });
    expect(s.execute).not.toHaveBeenCalled();
  });
});
