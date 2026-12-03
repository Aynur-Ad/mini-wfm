import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { firstValueFrom, of, throwError } from 'rxjs';
import { PATH_METADATA } from '@nestjs/common/constants';
import { WorkOrdersController } from './work-orders.controller.js';
import { WorkOrdersService } from './work-orders.service.js';
import type { WorkforceClient } from '../common/clients/workforce-client.js';
import { ROLES_KEY } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';

describe('MWFM-48 API yönlendirmesi', () => {
  it('iki query ve yanıt TCP köprüsünde korunur', async () => {
    const response = { items: [], truncated: false };
    const send = vi.fn().mockReturnValue(of(response));
    const service = new WorkOrdersService({
      send,
    } as unknown as WorkforceClient);
    const controller = new WorkOrdersController(service);
    const map = { bbox: '29,41,29.1,41.1', overdue: false };
    const nearby = { lat: 41.037, lng: 28.9857, radius: 2000 };
    expect(await firstValueFrom(controller.map(map))).toBe(response);
    await firstValueFrom(controller.nearby(nearby));
    expect(send.mock.calls).toEqual([
      ['findWorkOrdersMap', map],
      ['findNearbyWorkOrders', nearby],
    ]);
  });
  it('statik yollar id yolundan önce tanımlanır ve üç rol için okunabilir', () => {
    const proto = WorkOrdersController.prototype;
    const methods = Object.getOwnPropertyNames(proto);
    for (const method of ['map', 'nearby'] as const) {
      expect(Reflect.getMetadata(PATH_METADATA, proto[method])).toBe(method);
      expect(methods.indexOf(method)).toBeLessThan(methods.indexOf('findOne'));
      expect(Reflect.getMetadata(ROLES_KEY, proto[method])).toEqual([
        AccountRole.ADMIN,
        AccountRole.PLANNER,
        AccountRole.VIEWER,
      ]);
    }
  });
  it('servis hatasını başarılı boş yanıta çevirmeden iletir', async () => {
    const error = new Error('workforce unavailable');
    const service = new WorkOrdersService({
      send: () => throwError(() => error),
    } as unknown as WorkforceClient);
    await expect(
      firstValueFrom(service.map({ bbox: '29,41,29.1,41.1' })),
    ).rejects.toBe(error);
  });
});
