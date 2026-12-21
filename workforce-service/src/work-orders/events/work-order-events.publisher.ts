import { Injectable } from '@nestjs/common';
import {
  NotificationOutbox,
  type WorkTopic,
} from '../../common/outbox/notification-outbox.js';
import type { WorkOrderEvent } from './work-order-events.js';
@Injectable()
export class WorkOrderEventsPublisher {
  constructor(private readonly outbox: NotificationOutbox) {}
  publish(topic: WorkTopic, event: WorkOrderEvent) {
    return this.outbox.publish(topic, event);
  }
}
