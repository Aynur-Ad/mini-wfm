import type { ZonesService } from '../zones/zones.service.js';
import { describe, it, expect, vi } from 'vitest';
import { WorkOrdersController } from './work-orders.controller.js';
import type { WorkOrdersService } from './work-orders.service.js';
import type { FailureCatalogService } from './failure-catalog.service.js';
describe('İş emri mapping yanıtı', () => {
  it('CRUD ve liste yanıtları mapping ile zenginleştirilir', async () => {
    const record = { id: 1, reasonCode: 'ARZ-01', faultCodeVersion: 'edas-v2' };
    const orders = {
      create: vi.fn().mockResolvedValue(record),
      findOne: vi.fn().mockResolvedValue(record),
      update: vi.fn().mockResolvedValue(record),
      changeStatus: vi.fn().mockResolvedValue(record),
      findAll: vi.fn().mockResolvedValue({ data: [record], total: 1 }),
    };
    const enrich = (row: typeof record) => ({
      ...row,
      reasonMappingCode: 'OMS_ARZ_01',
    });
    const catalog = {
      enrichOrder: vi.fn(enrich),
      enrichOrders: vi.fn((rows: (typeof record)[]) => rows.map(enrich)),
    };
    const controller = new WorkOrdersController(
        orders as unknown as WorkOrdersService,
        catalog as unknown as FailureCatalogService,
        {
          forLocation: vi
            .fn()
            .mockResolvedValue({ teamId: 9, teamName: 'Merkez' }),
        } as unknown as ZonesService,
      ),
      dto = {} as never;
    for (const result of [
      await controller.create(dto),
      await controller.findOne(1),
      await controller.update(dto),
      await controller.changeStatus(dto),
    ])
      expect(result).toMatchObject({ reasonMappingCode: 'OMS_ARZ_01' });
    expect(await controller.findOne(1)).toMatchObject({
      zone: { teamId: 9, teamName: 'Merkez' },
    });
    expect(await controller.findAll(dto)).toMatchObject({
      data: [{ reasonMappingCode: 'OMS_ARZ_01' }],
    });
  });
});
