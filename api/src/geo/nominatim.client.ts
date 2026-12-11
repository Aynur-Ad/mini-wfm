import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.js';
import { isGeocodeResults } from './geocode-model.js';
import type { GeocodeResult } from './geocode-model.js';

@Injectable()
export class NominatimClient {
  private tail: Promise<void> = Promise.resolve();
  private lastStartedAt: number | undefined;
  constructor(private readonly config: ConfigService<Environment, true>) {}

  search(query: string): Promise<GeocodeResult[]> {
    // B32: tek API kopyasında bütün kullanıcılar aynı sırayı paylaşır.
    const job = this.tail.then(async () => {
      const waitMs =
        this.lastStartedAt === undefined
          ? 0
          : Math.max(0, 1000 - (Date.now() - this.lastStartedAt));
      if (waitMs)
        await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
      return this.request(query);
    });
    this.tail = job.then(
      () => undefined,
      () => undefined,
    );
    return job;
  }

  private async request(query: string): Promise<GeocodeResult[]> {
    const url = new URL(this.config.get('NOMINATIM_URL', { infer: true }));
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('countrycodes', 'tr');
    url.searchParams.set('limit', '5');
    url.searchParams.set('accept-language', 'tr');
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        (async () => {
          this.lastStartedAt = Date.now();
          const response = await fetch(url, {
            headers: {
              'User-Agent': this.config.get('NOMINATIM_USER_AGENT', {
                infer: true,
              }),
              Accept: 'application/json',
            },
            signal: controller.signal,
            redirect: 'error',
          });
          if (!response.ok) throw new Error('Nominatim HTTP hatası');
          const body: unknown = await response.json();
          if (!Array.isArray(body))
            throw new Error('Geçersiz sağlayıcı yanıtı');
          const results = body.slice(0, 5).map((value: unknown) => {
            if (!value || typeof value !== 'object')
              throw new Error('Geçersiz sağlayıcı sonucu');
            const row = value as Record<string, unknown>;
            if (
              typeof row.display_name !== 'string' ||
              typeof row.lat !== 'string' ||
              typeof row.lon !== 'string' ||
              !row.lat.trim() ||
              !row.lon.trim()
            )
              throw new Error('Geçersiz sağlayıcı sonucu');
            const raw = {
              label: row.display_name.trim(),
              location: { lat: Number(row.lat), lng: Number(row.lon) },
            };
            if (!isGeocodeResults([raw]))
              throw new Error('Geçersiz sağlayıcı koordinatı');
            return {
              label: raw.label,
              location: {
                lat: Number(raw.location.lat.toFixed(6)),
                lng: Number(raw.location.lng.toFixed(6)),
              },
            };
          });
          if (!isGeocodeResults(results))
            throw new Error('Geçersiz sağlayıcı koordinatı');
          return results;
        })(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            reject(new Error('Nominatim zaman aşımı'));
          }, 5000);
        }),
      ]);
    } catch {
      throw new ServiceUnavailableException(
        'Adres arama servisine şu anda ulaşılamıyor',
      );
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }
}
