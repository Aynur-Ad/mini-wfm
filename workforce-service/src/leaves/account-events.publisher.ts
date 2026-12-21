import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  requestContext,
  resolveCorrelationId,
} from '../common/logging/request-context.js';
import {
  NotificationOutbox,
  type LeaveTopic,
} from '../common/outbox/notification-outbox.js';
export interface AccountEvent {
  entityId: number;
  recipientAccountIds: number[];
  title: string;
  body: string;
}
export interface LeaveEvent extends AccountEvent {
  eventId: string;
  occurredAt: string;
  correlationId: string;
}
export function leaveEvent(data: AccountEvent): LeaveEvent {
  return {
    ...data,
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
    correlationId: resolveCorrelationId(
      requestContext.getStore()?.correlationId,
    ),
  };
}
@Injectable()
export class AccountEventsPublisher {
  constructor(private readonly outbox: NotificationOutbox) {}
  publish(type: LeaveTopic, event: LeaveEvent) {
    return this.outbox.publish(type, event);
  }
}
