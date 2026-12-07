import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { GeocodeService } from './geocode.service.js';
import { geocodeKey, normalizeGeocodeQuery } from './geocode-model.js';
import type { RedisService } from '../common/redis/redis.service.js';
import type { NominatimClient } from './nominatim.client.js';

const results = [
  { label: 'Taksim, İstanbul', location: { lat: 41.037, lng: 28.9857 } },
];
function setup() {
  const redis = {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
  };
  const provider = { search: vi.fn().mockResolvedValue(results) };
  const service = new GeocodeService(
    redis as unknown as RedisService,
    provider as unknown as NominatimClient,
  );
  return { redis, provider, service };
}
beforeEach(() => vi.restoreAllMocks());
describe('MWFM-49 normalizasyon ve cache', () => {
  it.each([
    [' Bağdat Caddesi No:5 ', 'bağdat caddesi no:5'],
    ['İSTİKLAL CADDESİ', 'istiklal caddesi'],
    ['KIRIKKALE', 'kırıkkale'],
    ['  Bağdat\t Caddesi\n No:5  ', 'bağdat caddesi no:5'],
  ])('%j → %j', (input, expected) => {
    expect(normalizeGeocodeQuery(input)).toBe(expected);
  });
  it('cache varken provider çağrılmaz', async () => {
    const { redis, provider, service } = setup();
    redis.get.mockResolvedValue(JSON.stringify(results));
    expect(await service.search(' TAKSİM ')).toEqual({
      results,
      source: 'cache',
    });
    expect(redis.get).toHaveBeenCalledWith(geocodeKey('taksim'));
    expect(provider.search).not.toHaveBeenCalled();
  });
  it('ilk istek provider, normalize eşdeğer ikinci istek cache olur; 30 gün EX kullanılır', async () => {
    const { redis, provider, service } = setup();
    redis.get
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(JSON.stringify(results));
    expect((await service.search('  İSTİKLAL   CADDESİ ')).source).toBe(
      'provider',
    );
    expect((await service.search('istiklal caddesi')).source).toBe('cache');
    expect(provider.search).toHaveBeenCalledExactlyOnceWith('istiklal caddesi');
    expect(redis.set).toHaveBeenCalledWith(
      'mwfm:geo:geocode:istiklal caddesi',
      JSON.stringify(results),
      2592000,
    );
  });
  it('boş sonuç 1 gün cache olur ve [] cache hit sayılır', async () => {
    const { redis, provider, service } = setup();
    provider.search.mockResolvedValue([]);
    expect(await service.search('bilinmeyen adres')).toEqual({
      results: [],
      source: 'provider',
    });
    expect(redis.set).toHaveBeenCalledWith(expect.any(String), '[]', 86400);
    redis.get.mockResolvedValue('[]');
    expect(await service.search('bilinmeyen adres')).toEqual({
      results: [],
      source: 'cache',
    });
    expect(provider.search).toHaveBeenCalledOnce();
  });
  it('Redis read/write hataları aramayı engellemez', async () => {
    const { redis, provider, service } = setup();
    redis.get.mockRejectedValue(new Error('offline'));
    redis.set.mockRejectedValue(new Error('offline'));
    expect(await service.search('Taksim')).toEqual({
      results,
      source: 'provider',
    });
    expect(await service.search('Taksim')).toEqual({
      results,
      source: 'provider',
    });
    expect(provider.search).toHaveBeenCalledTimes(2);
  });
  it.each([
    'broken json',
    '{}',
    'null',
    '[{"label":"bad","location":{"lat":1,"lng":2}}]',
  ])('bozuk cache kaynak veriden yenilenir: %s', async (cached) => {
    const { redis, provider, service } = setup();
    redis.get.mockResolvedValue(cached);
    expect((await service.search('Taksim')).source).toBe('provider');
    expect(redis.del).toHaveBeenCalled();
    expect(provider.search).toHaveBeenCalledOnce();
  });
  it('provider hata/timeout verirse cache yazılmaz ve sonraki istek tekrar denenebilir', async () => {
    const { redis, provider, service } = setup();
    provider.search.mockRejectedValueOnce(
      new ServiceUnavailableException('timeout'),
    );
    await expect(service.search('Taksim')).rejects.toMatchObject({
      status: 503,
    });
    expect(redis.set).not.toHaveBeenCalled();
    expect((await service.search('Taksim')).source).toBe('provider');
  });
  it('eşzamanlı aynı adres yalnız bir dış isteğe dönüşür', async () => {
    const { provider, service } = setup();
    const values = await Promise.all([
      service.search('Taksim'),
      service.search(' TAKSİM '),
      service.search('taksim'),
    ]);
    expect(provider.search).toHaveBeenCalledOnce();
    expect(values).toHaveLength(3);
  });
  it.each(['', '  ', 'ab', 'a'.repeat(201)])(
    'geçersiz sorgu cache/provider çağrılmadan reddedilir',
    async (q) => {
      const { redis, provider, service } = setup();
      await expect(service.search(q)).rejects.toMatchObject({ status: 400 });
      expect(redis.get).not.toHaveBeenCalled();
      expect(provider.search).not.toHaveBeenCalled();
    },
  );
});
