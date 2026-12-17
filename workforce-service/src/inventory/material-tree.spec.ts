import { expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { DefinitionsService } from './definitions.service.js';
import type { InventoryEventsPublisher } from './inventory-events.publisher.js';

function setup(isKit: boolean) {
  const root = { id: 2, code: 'ROOT', unit: 'PIECE', isKit };
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('material_substitute')) return [{ substituteId: 4 }];
    if (sql.includes('WITH RECURSIVE'))
      return [
        { id: 1, code: 'LEAF', unit: 'METER', components: [] },
        { ...root, components: [{ componentId: 1, quantity: 2.5 }] },
      ];
    return [root];
  });
  const service = new DefinitionsService(
    { query, manager: { query } } as unknown as DataSource,
    {} as InventoryEventsPublisher,
  );
  return { service, query };
}
it('returns the tree and keeps direct components and substitutes on the root', async () => {
  const { service, query } = setup(true);
  const detail = await service.findMaterial(2);
  expect(detail.components).toEqual([{ componentId: 1, quantity: 2.5 }]);
  expect(detail.substitutes).toEqual([{ substituteId: 4 }]);
  expect(detail.tree.map((row) => row.code)).toEqual(['LEAF', 'ROOT']);
  expect(query).toHaveBeenCalledTimes(3);
});
it('skips recursive reads for a leaf', async () => {
  const { service, query } = setup(false);
  expect(await service.findMaterial(2)).toMatchObject({
    components: [],
    tree: [],
  });
  expect(query).toHaveBeenCalledTimes(2);
});
