import { Injectable, Logger } from '@nestjs/common';
import { RedisConnection } from './redis.connection.js';

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);
  constructor(private readonly connection: RedisConnection) {}

  get(key: string): Promise<string | null> {
    return this.execute(() => this.connection.client.get(key));
  }
  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (!Number.isSafeInteger(ttlSeconds) || ttlSeconds < 1)
      throw new RangeError('Redis TTL pozitif bir tam sayı olmalı.');
    JSON.parse(value); // P11: yalnız JSON metni; TTL'siz veya geçersiz değer yazma.
    await this.execute(() =>
      this.connection.client.set(key, value, { EX: ttlSeconds }),
    );
  }
  async del(key: string): Promise<void> {
    await this.execute(() => this.connection.client.del(key));
  }

  private async execute<T>(command: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!this.connection.client.isReady) throw new Error('Redis hazır değil');
      return await Promise.race([
        command(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Redis zaman aşımı')), 500);
        }),
      ]);
    } catch {
      // Adres/anahtar/bağlantı parolası loglanmaz. Çağıran kod kaynak veriye döner.
      this.logger.warn(
        'Redis önbellek işlemi başarısız; kaynak veri kullanılmalı.',
      );
      throw new Error('Redis önbelleğine ulaşılamıyor');
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
}
