import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../common/redis/redis.service.js';
import { NominatimClient } from './nominatim.client.js';
import {
  geocodeKey,
  GEOCODE_EMPTY_TTL,
  GEOCODE_SUCCESS_TTL,
  isGeocodeResults,
  normalizeGeocodeQuery,
} from './geocode-model.js';
import type { GeocodeResponse } from './geocode-model.js';

@Injectable()
export class GeocodeService {
  private readonly logger = new Logger(GeocodeService.name);
  private readonly inFlight = new Map<string, Promise<GeocodeResponse>>();
  constructor(
    private readonly redis: RedisService,
    private readonly provider: NominatimClient,
  ) {}

  async search(query: string): Promise<GeocodeResponse> {
    if (typeof query !== 'string')
      throw new BadRequestException('q 3–200 karakter olmalı');
    const normalized = normalizeGeocodeQuery(query);
    const length = Array.from(normalized).length;
    if (length < 3 || length > 200)
      throw new BadRequestException('q 3–200 karakter olmalı');
    const key = geocodeKey(normalized);
    const pending = this.inFlight.get(key);
    if (pending) return pending;
    const job = this.resolve(key, normalized);
    this.inFlight.set(key, job);
    try {
      return await job;
    } finally {
      this.inFlight.delete(key);
    }
  }

  private async resolve(key: string, query: string): Promise<GeocodeResponse> {
    let cached: string | null = null;
    try {
      cached = await this.redis.get(key);
    } catch {
      /* B30: kaynak servise devam et. */
    }
    if (cached !== null) {
      try {
        const value: unknown = JSON.parse(cached);
        if (isGeocodeResults(value)) return { results: value, source: 'cache' };
      } catch {
        /* Bozuk önbellek, geçerli bir boş sonuç değildir. */
      }
      this.logger.warn('Geçersiz adres önbelleği yok sayıldı.');
      try {
        await this.redis.del(key);
      } catch {
        /* Cache temizliği de en iyi çabayla yapılır. */
      }
    }
    const results = await this.provider.search(query); // Hata/timeout durumunda hiçbir değer yazılmaz.
    try {
      await this.redis.set(
        key,
        JSON.stringify(results),
        results.length ? GEOCODE_SUCCESS_TTL : GEOCODE_EMPTY_TTL,
      );
    } catch {
      /* Sağlayıcı sonucu Redis yazılamasa da kullanıcıya döner. */
    }
    return { results, source: 'provider' };
  }
}
