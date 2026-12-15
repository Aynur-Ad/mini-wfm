import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { randomUUID } from 'node:crypto';
import {
  requestContext,
  resolveCorrelationId,
} from '../common/logging/request-context.js';
export interface AccountEvent {
  entityId: number;
  recipientAccountIds: number[];
  title: string;
  body: string;
}
@Injectable()
export class AccountEventsPublisher {
  private readonly logger = new Logger(AccountEventsPublisher.name);
  constructor(private readonly config: ConfigService) {}
  async publish(
    type: 'leaveRequested' | 'leaveDecided' | 'leaveExpired',
    event: AccountEvent,
  ) {
    const eventId = randomUUID();
    const client = ClientProxyFactory.create({
      transport: Transport.RMQ,
      options: {
        urls: [this.config.getOrThrow<string>('RABBITMQ_URL')],
        queue: this.config.getOrThrow<string>('RABBITMQ_QUEUE'),
        queueOptions: { durable: true },
        persistent: true,
      },
    });
    try {
      await firstValueFrom(
        client
          .emit(type, {
            ...event,
            eventId,
            occurredAt: new Date().toISOString(),
            correlationId: resolveCorrelationId(
              requestContext.getStore()?.correlationId,
            ),
          })
          .pipe(
            timeout(
              this.config.get<number>('EVENT_PUBLISH_TIMEOUT_MS') ?? 1500,
            ),
          ),
      );
    } catch {
      this.logger.error(
        JSON.stringify({ eventId, type, message: 'İzin olayı yayınlanamadı' }),
      );
    } finally {
      try {
        await client.close();
      } catch {
        this.logger.warn('İzin olay bağlantısı kapatılamadı');
      }
    }
  }
}
