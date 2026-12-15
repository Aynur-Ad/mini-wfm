import { Controller, Logger } from '@nestjs/common';
import {
  Ctx,
  EventPattern,
  Payload,
  RmqContext,
  Transport,
} from '@nestjs/microservices';
import type { Channel, ConsumeMessage } from 'amqplib';
import { DataSource } from 'typeorm';
export interface LeaveEvent {
  eventId: string;
  correlationId: string;
  entityId: number;
  recipientAccountIds: number[];
  title: string;
  body: string;
  occurredAt: string;
}
export class InvalidLeaveEvent extends Error {}
export function readLeaveEvent(input: unknown): LeaveEvent {
  const e = input as LeaveEvent | null;
  const id = (n: unknown) =>
    typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 2147483647;
  if (
    !e ||
    typeof e !== 'object' ||
    typeof e.eventId !== 'string' ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      e.eventId,
    ) ||
    !id(e.entityId) ||
    !Array.isArray(e.recipientAccountIds) ||
    !e.recipientAccountIds.every(id) ||
    typeof e.title !== 'string' ||
    !e.title ||
    e.title.length > 200 ||
    typeof e.body !== 'string' ||
    !e.body ||
    e.body.length > 2000 ||
    typeof e.occurredAt !== 'string' ||
    !Number.isFinite(Date.parse(e.occurredAt)) ||
    typeof e.correlationId !== 'string' ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(e.correlationId)
  )
    throw new InvalidLeaveEvent('Geçersiz izin olayı');
  return e;
}
@Controller()
export class LeaveEventsController {
  private readonly logger = new Logger(LeaveEventsController.name);
  constructor(private readonly source: DataSource) {}
  @EventPattern<string>('leaveRequested', Transport.RMQ) requested(
    @Payload() d: unknown,
    @Ctx() c: RmqContext,
  ) {
    return this.consume('leaveRequested', d, c);
  }
  @EventPattern<string>('leaveDecided', Transport.RMQ) decided(
    @Payload() d: unknown,
    @Ctx() c: RmqContext,
  ) {
    return this.consume('leaveDecided', d, c);
  }
  @EventPattern<string>('leaveExpired', Transport.RMQ) expired(
    @Payload() d: unknown,
    @Ctx() c: RmqContext,
  ) {
    return this.consume('leaveExpired', d, c);
  }
  async consume(type: string, input: unknown, c: RmqContext) {
    const channel = c.getChannelRef() as Channel,
      message = c.getMessage() as ConsumeMessage;
    try {
      const e = readLeaveEvent(input);
      await this.source.transaction(async (m) => {
        const rows = await m.query(
          'INSERT INTO notification.processed_event(event_id) VALUES($1) ON CONFLICT DO NOTHING RETURNING event_id',
          [e.eventId],
        );
        if (!rows.length) return;
        for (const accountId of new Set(e.recipientAccountIds))
          await m.query(
            `INSERT INTO notification.notification(event_id,type,account_id,title,body,entity_type,entity_id) VALUES($1,$2,$3,$4,$5,'LEAVE',$6) ON CONFLICT DO NOTHING`,
            [e.eventId, type, accountId, e.title, e.body, e.entityId],
          );
      });
      channel.ack(message);
    } catch (e) {
      const invalid = e instanceof InvalidLeaveEvent;
      this.logger.error(
        invalid ? 'Geçersiz izin olayı' : 'İzin bildirimi kaydedilemedi',
      );
      channel.nack(message, false, !invalid);
    }
  }
}
