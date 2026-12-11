import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { WorkforceClient } from './common/clients/workforce-client.js';
import { forkJoin, from, map, timeout } from 'rxjs';
import { RedisService } from './common/redis/redis.service.js';
import type { HealthResponse } from './app.controller.js';

@Injectable()
export class AppService {
  constructor(
    @Inject('WORKFORCE_SERVICE')
    private readonly workforceClient: WorkforceClient,
    private readonly redis: RedisService,
  ) {}

  getHealth() {
    // GET eksik anahtarda da başarılı olur; health önbelleğe TTL'siz bir anahtar yazmaz.
    const redis = this.redis.get('mwfm:health:probe').then(
      () => 'up' as const,
      () => 'down' as const,
    );
    return forkJoin({
      workforce: this.workforceClient
        .send<string>('ping', {})
        .pipe(timeout(3000)),
      redis: from(redis),
    }).pipe(
      map(({ workforce, redis }): HealthResponse => {
        if (workforce !== 'pong')
          throw new ServiceUnavailableException(
            'Workforce servisine ulaşılamıyor',
          );
        // Redis yardımcı önbellektir; down olsa bile uygulama sağlıklıdır.
        return { status: 'ok', workforce: 'up', redis };
      }),
    );
  }
}
