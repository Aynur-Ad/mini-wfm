import { Injectable, Inject, Logger } from '@nestjs/common';
import { firstValueFrom, timeout } from 'rxjs';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { RedisService } from '../common/redis/redis.service.js';
import { isDashboardSummary } from './dashboard-summary.js';
import type { DashboardSummary } from './dashboard-summary.js';
const key = 'mwfm:dashboard:summary';
@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);
  private pending?: Promise<DashboardSummary>;
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly workforce: WorkforceClient,
    private readonly redis: RedisService,
  ) {}
  async summary(): Promise<DashboardSummary> {
    try {
      const cached = await this.redis.get(key);
      if (cached) {
        const data: unknown = JSON.parse(cached);
        if (isDashboardSummary(data)) return data;
        this.logger.warn('Geçersiz özet önbelleği yeniden hesaplanıyor');
      }
    } catch {
      this.logger.warn('Özet kaynaktan hesaplanacak');
    }
    if (!this.pending)
      this.pending = this.build().finally(() => {
        this.pending = undefined;
      });
    return this.pending;
  }
  private async build(): Promise<DashboardSummary> {
    const data = await firstValueFrom(
      this.workforce
        .send<DashboardSummary>('buildDashboardSummary', {})
        .pipe(timeout(5000)),
    );
    if (!isDashboardSummary(data))
      throw new Error('Özet servisi geçersiz yanıt döndürdü');
    try {
      await this.redis.set(key, JSON.stringify(data), 600);
    } catch {
      this.logger.warn('Özet önbelleğe yazılamadı');
    }
    return data;
  }
}
