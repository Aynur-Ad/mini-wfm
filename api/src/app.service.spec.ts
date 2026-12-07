import { RedisService } from './common/redis/redis.service.js';
import { Test } from '@nestjs/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AppService } from './app.service.js';

describe('AppService', () => {
  let service: AppService;
  const client = { send: vi.fn() };
  const redis = { get: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    redis.get.mockResolvedValue(null);
    const module = await Test.createTestingModule({
      providers: [
        AppService,
        { provide: 'WORKFORCE_SERVICE', useValue: client },
        { provide: RedisService, useValue: redis },
      ],
    }).compile();
    service = module.get(AppService);
  });

  it('workforce ping ve Redis durumunu birlikte döndürür', async () => {
    client.send.mockReturnValue(of('pong'));
    expect(await firstValueFrom(service.getHealth())).toEqual({
      status: 'ok',
      workforce: 'up',
      redis: 'up',
    });
    expect(client.send).toHaveBeenCalledWith('ping', {});
  });

  it('Redis kapalıyken health başarılı ve redis down olur', async () => {
    client.send.mockReturnValue(of('pong'));
    redis.get.mockRejectedValue(new Error('redis down'));
    expect(await firstValueFrom(service.getHealth())).toEqual({
      status: 'ok',
      workforce: 'up',
      redis: 'down',
    });
  });

  it('TCP bağlantı hatasını değiştirmeden iletir', async () => {
    const error = Object.assign(new Error('Bağlantı reddedildi'), {
      code: 'ECONNREFUSED',
    });
    client.send.mockReturnValue(throwError(() => error));
    await expect(firstValueFrom(service.getHealth())).rejects.toBe(error);
  });
});
