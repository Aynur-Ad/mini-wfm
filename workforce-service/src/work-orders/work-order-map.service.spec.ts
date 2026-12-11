import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { WorkOrderMapService } from './work-order-map.service.js';
import type { WorkOrder } from './entities/work-order.entity.js';
import type {
  QueryWorkOrderMapDto,
  QueryNearbyWorkOrdersDto,
} from './dto/query-work-order-map.dto.js';

function setup(rows: object[] = []) {
  const query = Object.fromEntries(
    [
      'select',
      'addSelect',
      'where',
      'andWhere',
      'setParameters',
      'orderBy',
      'addOrderBy',
      'limit',
    ].map((name) => [name, vi.fn().mockReturnThis()]),
  );
  query.getRawMany = vi.fn().mockResolvedValue(rows);
  const repository = { createQueryBuilder: vi.fn().mockReturnValue(query) };
  const service = new WorkOrderMapService(
    repository as unknown as Repository<WorkOrder>,
  );
  return { query, repository, service };
}
const row = {
  id: 1,
  code: 'IE-2026-00001',
  title: 'Taksim',
  priority: 'HIGH',
  status: 'OPEN',
  teamId: null,
  dueAt: new Date('2099-01-01'),
  location: { type: 'Point', coordinates: [28.9857, 41.037] },
  address: null,
  isOverdue: false,
};

describe('MWFM-48 workforce sorguları', () => {
  it('iptal filtresi gönderilse bile harita sorgusunda CANCELLED hariç tutulur', async () => {
    const { service, query } = setup();
    await service.map({
      bbox: '28.9,41,29.1,41.1',
      status: ['CANCELLED', 'OPEN'],
    } as QueryWorkOrderMapDto);
    expect(query.andWhere).toHaveBeenCalledWith(
      'wo.status <> :cancelledStatus',
      { cancelledStatus: 'CANCELLED' },
    );
    expect(query.andWhere).toHaveBeenCalledWith('wo.status IN (:...statuses)', {
      statuses: ['CANCELLED', 'OPEN'],
    });
  });
  it.each([0, 2000, 2001])(
    '%i ham sonuç için limit ve truncated doğru',
    async (count) => {
      const { service, query } = setup(
        Array.from({ length: count }, (_, i) => ({ ...row, id: i + 1 })),
      );
      const result = await service.map({ bbox: '28.9,41,29.1,41.1' });
      expect(result.items).toHaveLength(Math.min(count, 2000));
      expect(result.truncated).toBe(count > 2000);
      expect(query.limit).toHaveBeenCalledWith(2001);
      if (count)
        expect(result.items[0].location).toEqual({ lat: 41.037, lng: 28.9857 });
    },
  );
  it.each([
    { bbox: '30,41,29,42' },
    { bbox: '28,40,30,41' },
    { bbox: '29,41,30;DELETE,42' },
    { status: ['invalid'] },
    { status: [] },
    { priority: 'invalid' },
    { teamId: 0 },
    { teamId: '1' },
    { overdue: 'false' },
  ])('geçersiz TCP girdisi SQL çalıştırmaz: %j', async (input) => {
    const { service, repository } = setup();
    await expect(
      service.map({
        bbox: '29,41,29.1,41.1',
        ...input,
      } as QueryWorkOrderMapDto),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });
  it('boş sonuçlarda da iki yanıt sözleşmesi korunur', async () => {
    const { service } = setup();
    expect(await service.map({ bbox: '29,41,29.1,41.1' })).toEqual({
      items: [],
      truncated: false,
    });
    expect(await service.nearby({ lat: 41, lng: 29 })).toEqual({ items: [] });
  });
  it('yakınlıkta metreyi korur ve detay alanlarını dışarı sızdırmaz', async () => {
    const { service, query } = setup([
      { ...row, distanceM: 123.456, description: 'private', createdById: 99 },
    ]);
    const result = await service.nearby({ lat: 41.037, lng: 28.9857 });
    expect(query.limit).toHaveBeenCalledWith(50);
    expect(query.setParameters).toHaveBeenCalledWith({
      lat: 41.037,
      lng: 28.9857,
      radius: 5000,
    });
    expect(result.items[0]).toMatchObject({
      distanceM: 123.456,
      location: { lat: 41.037, lng: 28.9857 },
    });
    expect(result.items[0]).not.toHaveProperty('description');
    expect(result.items[0]).not.toHaveProperty('createdById');
  });
  it.each([
    { lat: NaN },
    { lat: Infinity },
    { lat: 28.9857, lng: 41.037 },
    { lng: undefined },
    { radius: 0 },
    { radius: 50001 },
    { radius: '1000' },
    { radius: null },
    { radius: Infinity },
  ])('geçersiz yakınlık TCP girdisi reddedilir: %j', async (input) => {
    const { service, repository } = setup();
    await expect(
      service.nearby({
        lat: 41,
        lng: 29,
        ...input,
      } as QueryNearbyWorkOrdersDto),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });
});
