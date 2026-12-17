import { expect, it } from 'vitest';
import { inventoryColumns } from './list-columns.js';
it('miktar, birim ve stok durumu sayfalamadan önce uygulanır', () => {
  const f = inventoryColumns(
    'stock',
    JSON.stringify({
      filters: {
        quantity: { min: 0, max: 4.5 },
        unit: { values: ['KG'] },
        availability: { values: [] },
      },
      sort: { key: 'quantity', direction: 'desc' },
    }),
    [7],
    'm.code',
    'm.id',
  );
  expect(f.args).toEqual([7, 0, 4.5, ['KG'], []]);
  expect(f.paging).toBe('LIMIT $6 OFFSET $7');
  expect(f.order).toBe('s.quantity DESC NULLS LAST, m.id DESC');
});
it('hareketlerde Türkiye gün aralığı ve metin filtreleri birlikte çalışır', () => {
  const f = inventoryColumns(
    'movements',
    JSON.stringify({
      filters: {
        createdAt: { from: '2026-12-12', to: '2026-12-15' },
        actor: { text: 'Ali' },
      },
    }),
    [],
    's.id',
    's.id',
  );
  expect(f.extra).toContain('Europe/Istanbul');
  expect(f.args).toEqual(['2026-12-12', '2026-12-15', '%Ali%']);
});
it.each([
  '{',
  '{"sort":{"key":"unknown","direction":"asc"}}',
  '{"filters":{"quantity":{"min":"x"}}}',
])('geçersiz filtre %s', (raw) => {
  expect(() => inventoryColumns('stock', raw, [], 'm.code', 'm.id')).toThrow();
});
