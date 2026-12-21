import { Injectable, Logger, Module } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import type { WorkOrderEvent } from '../../work-orders/events/work-order-events.js';
import type { LeaveEvent } from '../../leaves/account-events.publisher.js';
import { NotificationTransport } from './notification-transport.js';
export type WorkTopic =
  | 'workOrderAssigned'
  | 'workOrderStatusChanged'
  | 'workOrderOverdue'
  | 'workOrderCommented';
export type LeaveTopic = 'leaveRequested' | 'leaveDecided' | 'leaveExpired';
export type Entry =
  | { topic: WorkTopic; payload: WorkOrderEvent }
  | { topic: LeaveTopic; payload: LeaveEvent };
export async function stageNotifications(
  manager: EntityManager,
  entries: Entry[],
) {
  if (!entries.length) return;
  await manager.query(
    `INSERT INTO workforce.notification_outbox(event_id,topic,payload)
 SELECT (entry->'payload'->>'eventId')::uuid,entry->>'topic',entry->'payload'
 FROM jsonb_array_elements($1::jsonb) AS entry`,
    [JSON.stringify(entries)],
  );
}
@Injectable()
export class NotificationOutbox {
  private readonly log = new Logger(NotificationOutbox.name);
  private running = false;
  constructor(
    private readonly db: DataSource,
    private readonly transport: NotificationTransport,
  ) {}
  // The lease expires after a crash. No database lock is held during AMQP I/O.
  async dispatch(id?: string) {
    const lease = randomUUID();
    const [row] = await this.db.query<(Entry & { attempts: number })[]>(
      `
 WITH candidate AS (
 SELECT event_id FROM workforce.notification_outbox
 WHERE available_at<=now() AND ($1::uuid IS NULL OR event_id=$1)
 ORDER BY available_at,created_at,event_id LIMIT 1 FOR UPDATE SKIP LOCKED
 ), claimed AS (
 UPDATE workforce.notification_outbox o SET lease=$2,
 available_at=now()+interval '30 seconds', attempts=attempts+1
 FROM candidate c WHERE c.event_id=o.event_id RETURNING o.topic,o.payload,o.attempts
 ) SELECT * FROM claimed`,
      [id ?? null, lease],
    );
    if (!row) return 'idle';
    const { topic, payload, attempts } = row;
    try {
      await this.transport.send(topic, payload);
    } catch {
      const delay = Math.min(300, 5 * 2 ** Math.min(6, attempts - 1));
      await this.db.query(
        `UPDATE workforce.notification_outbox SET lease=NULL,
 available_at=now()+$3::int*interval '1 second' WHERE event_id=$1 AND lease=$2`,
        [payload.eventId, lease, delay],
      );
      this.log.warn(
        JSON.stringify({
          topic,
          eventId: payload.eventId,
          correlationId: payload.correlationId,
          attempts,
          retrySeconds: delay,
        }),
      );
      return 'retry';
    }
    await this.db.query(
      'DELETE FROM workforce.notification_outbox WHERE event_id=$1 AND lease=$2',
      [payload.eventId, lease],
    );
    return 'sent';
  }
  async publish(topic: Entry['topic'], event: Entry['payload']) {
    try {
      await this.dispatch(event.eventId);
    } catch {
      this.log.error(
        JSON.stringify({
          topic,
          eventId: event.eventId,
          correlationId: event.correlationId,
          message: 'Bildirim yeniden denenecek',
        }),
      );
    }
  }
  @Interval(5000)
  async retry() {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 50; i++)
        if ((await this.dispatch()) !== 'sent') break;
    } catch {
      this.log.error('Bekleyen bildirimler işlenemedi');
    } finally {
      this.running = false;
    }
  }
}
@Module({
  providers: [NotificationOutbox, NotificationTransport],
  exports: [NotificationOutbox],
})
export class NotificationOutboxModule {}
