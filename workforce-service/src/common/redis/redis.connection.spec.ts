import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Environment } from '../../config/environment.js';
const mock = vi.hoisted(() => ({
  client: { on: vi.fn(), connect: vi.fn(), destroy: vi.fn(), isOpen: false },
  createClient: vi.fn(),
}));
vi.mock('redis', () => ({
  createClient: mock.createClient.mockReturnValue(mock.client),
}));
import { RedisConnection } from './redis.connection.js';
afterEach(() => {
  vi.clearAllMocks();
  mock.client.isOpen = false;
});
const config = {
  get: () => 'redis://127.0.0.1:6379',
} as unknown as ConfigService<Environment, true>;

describe('Redis bağlantı yaşam döngüsü', () => {
  it('Redis açılmasa da module init beklemez; uygulama kapanınca bağlantıyı sonlandırır', () => {
    mock.client.connect.mockReturnValue(new Promise(() => undefined));
    const connection = new RedisConnection(config);
    expect(connection.onModuleInit()).toBeUndefined();
    expect(mock.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        disableOfflineQueue: true,
        commandsQueueMaxLength: 100,
      }),
    );
    mock.client.isOpen = true;
    connection.onModuleDestroy();
    expect(mock.client.destroy).toHaveBeenCalledOnce();
  });
  it('yeniden bağlantı stratejisi Redis geri geldiğinde denemeye devam eder', () => {
    new RedisConnection(config);
    const options = mock.createClient.mock.calls.at(-1)![0] as {
      socket: { reconnectStrategy: (n: number) => number };
    };
    expect(options.socket.reconnectStrategy(0)).toBe(1000);
    expect(options.socket.reconnectStrategy(100)).toBe(10000);
  });
});
