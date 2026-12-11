import { Controller, Logger } from '@nestjs/common';
import {
  requestContext,
  resolveCorrelationId,
} from '../common/logging/request-context.js';
import {
  MessagePattern,
  Payload,
  RpcException,
  Transport,
} from '@nestjs/microservices';
import { AccountNotificationsService } from './account-notifications.service.js';
interface Envelope {
  correlationId?: string;
  actor?: { id: number; role: string } | null;
  data?: { page?: number; unreadOnly?: boolean; id?: number };
}
export function notificationAccount(envelope: Envelope): number {
  const actor = envelope?.actor;
  if (
    !actor ||
    !Number.isInteger(actor.id) ||
    actor.id < 1 ||
    actor.id > 2147483647
  )
    throw new RpcException({ statusCode: 401, message: 'Oturum gerekli' });
  if (!['ADMIN', 'PLANNER', 'VIEWER'].includes(actor.role))
    throw new RpcException({ statusCode: 403, message: 'Yetkiniz yok' });
  return actor.id;
}
@Controller()
export class AccountNotificationsController {
  private readonly logger = new Logger(AccountNotificationsController.name);
  constructor(private readonly service: AccountNotificationsService) {}
  private execute<T>(
    e: Envelope,
    handler: string,
    work: (accountId: number) => T,
  ): T {
    const accountId = notificationAccount(e);
    return requestContext.run(
      { correlationId: resolveCorrelationId(e.correlationId) },
      () => {
        this.logger.log(JSON.stringify({ handler, accountId }));
        return work(accountId);
      },
    );
  }
  @MessagePattern('myNotifications', Transport.TCP) list(
    @Payload() e: Envelope,
  ) {
    return this.execute(e, 'myNotifications', (id) =>
      this.service.list(id, e.data?.page, e.data?.unreadOnly),
    );
  }
  @MessagePattern('myNotificationCount', Transport.TCP) count(
    @Payload() e: Envelope,
  ) {
    return this.execute(e, 'myNotificationCount', (id) =>
      this.service.count(id),
    );
  }
  @MessagePattern('readMyNotification', Transport.TCP) read(
    @Payload() e: Envelope,
  ) {
    return this.execute(e, 'readMyNotification', (id) =>
      this.service.read(id, e.data?.id as number),
    );
  }
  @MessagePattern('readAllMyNotifications', Transport.TCP) readAll(
    @Payload() e: Envelope,
  ) {
    return this.execute(e, 'readAllMyNotifications', (id) =>
      this.service.readAll(id),
    );
  }
}
