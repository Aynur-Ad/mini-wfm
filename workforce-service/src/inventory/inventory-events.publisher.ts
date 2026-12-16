import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import type { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom, timeout } from 'rxjs';
import { randomUUID } from 'node:crypto';
import { GraphExportService } from './graph-export.service.js';
@Injectable()
export class InventoryEventsPublisher implements OnModuleDestroy {
  private client?: ClientProxy;
  private readonly logger = new Logger(InventoryEventsPublisher.name);
  constructor(
    private readonly exporter?: GraphExportService,
    private readonly config?: ConfigService,
  ) {}
  async changed(kind: string, id: number): Promise<void> {
    if (!this.exporter || !this.config) return;
    try {
      this.client ??= ClientProxyFactory.create({
        transport: Transport.RMQ,
        options: {
          urls: [this.config.getOrThrow<string>('RABBITMQ_URL')],
          queue:
            this.config.get<string>('INVENTORY_QUEUE') ?? 'inventory_events',
          queueOptions: { durable: true },
          persistent: true,
        },
      });
      for (const event of await this.exporter.one(kind, id))
        await lastValueFrom(
          this.client
            .emit(event.kind, {
              ...event,
              eventId: randomUUID(),
              occurredAt: new Date().toISOString(),
            })
            .pipe(timeout(1500)),
        );
    } catch {
      this.logger.error(
        'Envanter olayı yayınlanamadı; kuyruk bağlantısını kontrol edin ve grafı yeniden oluşturun',
      );
    }
  }
  onModuleDestroy() {
    this.client?.close();
  }
}
