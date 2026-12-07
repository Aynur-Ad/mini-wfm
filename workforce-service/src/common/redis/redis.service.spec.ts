import { afterEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { RedisService } from './redis.service.js';
import type { RedisConnection } from './redis.connection.js';

function setup() {
  const client = {
    isReady: true,
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue('OK'),
    del: vi.fn().mockResolvedValue(1),
  };
  const service = new RedisService({ client } as unknown as RedisConnection);
  return { client, service };
}
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe('RedisService — P11 sınırı', () => {
  it('get eksik anahtarı null döndürür, set EX kullanır ve del anahtarı siler', async () => {
    const { client, service } = setup();
    expect(await service.get('mwfm:test:item')).toBeNull();
    await service.set('mwfm:test:item', '{"ok":true}', 60);
    expect(client.set).toHaveBeenCalledWith('mwfm:test:item', '{"ok":true}', {
      EX: 60,
    });
    await service.del('mwfm:test:item');
    expect(client.del).toHaveBeenCalledWith('mwfm:test:item');
  });
  it.each([undefined, 0, -1, 1.5, Infinity, NaN])(
    'TTL olmadan/geçersiz TTL ile yazmaz: %j',
    async (ttl) => {
      const { client, service } = setup();
      await expect(service.set('k', '[]', ttl as number)).rejects.toThrow();
      expect(client.set).not.toHaveBeenCalled();
    },
  );
  it('JSON olmayan değer Redis komutuna dönüşmez', async () => {
    const { client, service } = setup();
    await expect(service.set('k', 'not-json', 60)).rejects.toThrow();
    expect(client.set).not.toHaveBeenCalled();
  });
  it('bağlantı hazır değilse hızlıca hata verir ve warn loglar', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const { client, service } = setup();
    client.isReady = false;
    await expect(service.get('k')).rejects.toThrow('Redis');
    expect(client.get).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });
  it('komut hatasını gizli ayrıntıları loglamadan bildirir', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const { client, service } = setup();
    client.get.mockRejectedValue(new Error('secret-connection-value'));
    await expect(service.get('private-address')).rejects.toThrow('Redis');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('private-address');
  });
  it('yanıtsız cache komutunda 500 ms sonra uygulamayı serbest bırakır', async () => {
    vi.useFakeTimers();
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { client, service } = setup();
    client.get.mockReturnValue(new Promise(() => undefined));
    const result = expect(service.get('k')).rejects.toThrow('Redis');
    await vi.advanceTimersByTimeAsync(500);
    await result;
  });
});
