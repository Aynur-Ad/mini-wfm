import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import {
  ClientProxyFactory,
  RpcException,
  Transport,
} from '@nestjs/microservices';
import type { ClientProxy } from '@nestjs/microservices';
import type { INestMicroservice } from '@nestjs/common';
import type { AddressInfo, Server } from 'node:net';
import { firstValueFrom, timeout } from 'rxjs';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { ZonesController } from './zones.controller.js';
import { ZonesService } from './zones.service.js';

describe('Bölge silme — gerçek TCP yanıt sözleşmesi', () => {
  let app: INestMicroservice, client: ClientProxy;
  const remove = vi.fn();
  const stored = new Set<number>();
  const send = (id: number) =>
    firstValueFrom(client.send('deleteTeamZone', id).pipe(timeout(2000)));
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ZonesController],
      providers: [{ provide: ZonesService, useValue: { remove } }],
    }).compile();
    app = module.createNestMicroservice({
      transport: Transport.TCP,
      options: { host: '127.0.0.1', port: 0 },
      logger: false,
    });
    await app.listen();
    const address = app.unwrap<Server>().address() as AddressInfo;
    client = ClientProxyFactory.create({
      transport: Transport.TCP,
      options: { host: '127.0.0.1', port: address.port },
    });
    await client.connect();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    stored.clear();
    stored.add(7);
    remove.mockImplementation(async (id: number) => {
      stored.delete(id);
    });
  });
  afterAll(async () => {
    client?.close();
    await app?.close();
  });
  it('silme tamamlandığında TCP boş akış yerine başarı yanıtı taşır', async () => {
    expect(await send(7)).toEqual({ deleted: true });
    expect(stored.has(7)).toBe(false);
    expect(remove).toHaveBeenCalledExactlyOnceWith(7);
  });
  it('bölgesi zaten silinmiş ekip için de boş olmayan başarı yanıtı döner', async () => {
    await send(7);
    expect(await send(7)).toEqual({ deleted: true });
    expect(stored.size).toBe(0);
  });
  it('silme işlemi bitmeden başarı yanıtı dönmez', async () => {
    let complete!: () => void;
    remove.mockReturnValue(
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
    );
    let settled = false;
    const pending = send(7).finally(() => {
      settled = true;
    });
    await vi.waitFor(() => expect(remove).toHaveBeenCalledOnce());
    expect(settled).toBe(false);
    complete();
    expect(await pending).toEqual({ deleted: true });
  });
  it('gerçek silme hatası başarıya çevrilmeden iletilir', async () => {
    remove.mockRejectedValue(
      new RpcException({
        statusCode: 403,
        message: 'Bu işlem için Yönetici yetkisi gerekir',
      }),
    );
    await expect(send(7)).rejects.toMatchObject({
      statusCode: 403,
      message: 'Bu işlem için Yönetici yetkisi gerekir',
    });
    expect(stored.has(7)).toBe(true);
  });
});
