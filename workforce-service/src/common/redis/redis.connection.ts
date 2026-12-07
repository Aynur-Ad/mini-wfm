import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import type { Environment } from '../../config/environment.js';

@Injectable()
export class RedisConnection implements OnModuleInit, OnModuleDestroy {
  readonly client: ReturnType<typeof createClient>;
  private readonly logger = new Logger(RedisConnection.name);
  private lastWarning = -Infinity;
  private stopping = false;

  constructor(config: ConfigService<Environment, true>) {
    this.client = createClient({
      url: config.get('REDIS_URL', { infer: true }),
      disableOfflineQueue: true,
      disableClientInfo: true,
      commandsQueueMaxLength: 100,
      socket: {
        connectTimeout: 500,
        reconnectStrategy: (retries) =>
          Math.min(1000 * 2 ** Math.min(retries, 4), 10000),
      },
    });
    this.client.on('error', () => {
      if (!this.stopping && Date.now() - this.lastWarning >= 30000) {
        this.lastWarning = Date.now();
        this.logger.warn(
          'Redis önbelleğine ulaşılamıyor; uygulama önbelleksiz devam ediyor.',
        );
      }
    });
  }

  onModuleInit(): void {
    // Bağlantıyı beklemek Redis kapalıyken uygulamanın açılmasını engellerdi.
    void this.client.connect().catch(() => {
      if (!this.stopping)
        this.logger.warn(
          'Redis bağlantısı kurulamadı; önbelleksiz devam ediliyor.',
        );
    });
  }
  onModuleDestroy(): void {
    this.stopping = true;
    if (this.client.isOpen) this.client.destroy();
  }
}
