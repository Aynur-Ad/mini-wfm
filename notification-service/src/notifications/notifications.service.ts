import { And, MoreThanOrEqual, LessThan } from 'typeorm';
import type { FindOptionsWhere } from 'typeorm';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import type { Repository } from 'typeorm';
import { Notification } from './notification.entity.js';
import type { WorkOrderEvent } from './work-order-event.js';
import { readEvent } from './event-validation.js';
export interface NotificationQuery {
  workforceUserId: number;
  type?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}
@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repository: Repository<Notification>,
  ) {}
  async handleAssigned(input: WorkOrderEvent): Promise<void> {
    const event = readEvent(input, true);
    return this.store(
      event,
      'workOrderAssigned',
      'Yeni iş emri atandı',
      `${event.workOrderCode} numaralı iş emri ekibinize atandı.`,
    );
  }
  async handleOverdue(input: WorkOrderEvent): Promise<void> {
    const event = readEvent(input, 'overdue');
    return this.store(
      event,
      'workOrderOverdue',
      'İş emri gecikti',
      `${event.workOrderCode} numaralı iş emrinin süresi doldu.`,
    );
  }
  async handleCommented(input: WorkOrderEvent): Promise<void> {
    const event = readEvent(input, 'commented');
    return this.store(
      {
        ...event,
        workforceUserIds: [],
        recipientAccountIds: (event.recipientAccountIds ?? []).filter(
          (id) => id !== event.authorAccountId,
        ),
      },
      'workOrderCommented',
      'İş emrine yorum eklendi',
      `${event.workOrderCode} numaralı iş emrine yeni yorum eklendi.`,
    );
  }
  private async store(
    event: WorkOrderEvent,
    type: string,
    title: string,
    body: string,
  ): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      // Kaynak eventId burada tekildir; paralel teslimler PK üzerinde bekler.
      const rows = await manager.query<{ event_id: string }[]>(
        'INSERT INTO "notification"."processed_event" ("event_id") VALUES ($1) ON CONFLICT ("event_id") DO NOTHING RETURNING "event_id"',
        [event.eventId],
      );
      if (!rows.length) return;
      const ids = [...new Set(event.workforceUserIds)];
      const accounts = [...new Set(event.recipientAccountIds ?? [])];
      if (!ids.length && !accounts.length) return;
      await manager
        .getRepository(Notification)
        .createQueryBuilder()
        .insert()
        .into(Notification)
        .values([
          ...ids.map((workforceUserId) => ({
            eventId: event.eventId,
            type,
            workforceUserId,
            title,
            body,
            entityType: 'WORK_ORDER',
            entityId: event.workOrderId,
          })),
          ...accounts.map((accountId) => ({
            eventId: event.eventId,
            type,
            accountId,
            title,
            body:
              type === 'workOrderOverdue'
                ? `${event.workOrderCode} gecikti`
                : body,
            entityType: 'WORK_ORDER',
            entityId: event.workOrderId,
          })),
        ])
        .orIgnore()
        .execute();
      // Marker ve bütün alıcılar aynı transaction'da yazılır; hata varsa hepsi geri alınır.
    });
  }
  async findAll(query: NotificationQuery) {
    const { workforceUserId, page = 1, limit = 10 } = query ?? {};
    if (
      !Number.isInteger(workforceUserId) ||
      workforceUserId < 1 ||
      workforceUserId > 2147483647 ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 2147483647 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      throw new RpcException({
        statusCode: 400,
        message: 'Personel ID, sayfa veya limit geçersiz',
      });
    const from = query.from === undefined ? undefined : new Date(query.from),
      to = query.to === undefined ? undefined : new Date(query.to);
    if (
      (query.type !== undefined &&
        !['workOrderAssigned', 'workOrderOverdue'].includes(query.type)) ||
      (from && !Number.isFinite(from.getTime())) ||
      (to && !Number.isFinite(to.getTime())) ||
      (from && to && from >= to)
    )
      throw new RpcException({
        statusCode: 400,
        message: 'Bildirim türü veya tarih aralığı geçersiz',
      });
    const where: FindOptionsWhere<Notification> = { workforceUserId };
    if (query.type) where.type = query.type;
    if (from && to) where.createdAt = And(MoreThanOrEqual(from), LessThan(to));
    else if (from) where.createdAt = MoreThanOrEqual(from);
    else if (to) where.createdAt = LessThan(to);
    const [data, total] = await this.repository.findAndCount({
      where,
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { data, total, page, limit };
  }
}
