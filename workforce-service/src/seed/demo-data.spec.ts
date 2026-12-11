import { describe, expect, it } from 'vitest';
import {
  ISTANBUL_CENTERS,
  makeDemoOrder,
  parseDemoArgs,
  randomLocation,
} from './demo-data.js';
import { WorkOrderStatus } from '../work-orders/work-order.enums.js';

describe('MWFM-47 demo verisi', () => {
  it('varsayılan 2000 ve farklı adet/reset yazımlarını kabul eder', () => {
    expect(parseDemoArgs([])).toEqual({ count: 2000, reset: false });
    for (const args of [
      ['1200'],
      ['--count', '1200'],
      ['--count=1200'],
      ['--', '1200'],
    ]) {
      expect(parseDemoArgs([...args, '--reset'])).toEqual({
        count: 1200,
        reset: true,
      });
    }
  });
  it.each([
    ['0'],
    ['-1'],
    ['1.5'],
    ['100001'],
    ['NaN'],
    ['--count'],
    ['--unknown'],
    ['2', '3'],
    ['--reset', '--reset'],
    ['--count', '--reset'],
  ])('geçersiz argümanı reddeder: %j', (...args: string[]) => {
    expect(() => parseDemoArgs(args)).toThrow();
  });
  it('10 merkezin tümünde, uç değerler dahil, küre ve WGS84 üst sınırında 3 km içinde kalır', () => {
    expect(ISTANBUL_CENTERS).toHaveLength(10);
    for (const center of ISTANBUL_CENTERS) {
      for (let i = 0; i < 360; i++) {
        let call = 0;
        const point = randomLocation(center, () =>
          call++ === 0 ? i / 360 : 1,
        );
        const rad = Math.PI / 180;
        const a =
          Math.sin(((point.lat - center.lat) * rad) / 2) ** 2 +
          Math.cos(center.lat * rad) *
            Math.cos(point.lat * rad) *
            Math.sin(((point.lng - center.lng) * rad) / 2) ** 2;
        const sphericalDistance = 2 * 6371008.8 * Math.asin(Math.sqrt(a));
        expect(sphericalDistance).toBeLessThanOrEqual(3000);
        // WGS84'ün en büyük eğrilik yarıçapı a²/b'dir. Bu çarpan,
        // yuvarlanmış noktanın elipsoidal mesafesi için koruyucu üst sınırdır.
        const wgs84UpperBound =
          sphericalDistance * (6378137 ** 2 / 6356752.314245 / 6371008.8);
        expect(wgs84UpperBound).toBeLessThanOrEqual(3000);
        expect(point.lat).toBeGreaterThanOrEqual(35.8);
        expect(point.lat).toBeLessThanOrEqual(42.2);
        expect(point.lng).toBeGreaterThanOrEqual(25.6);
        expect(point.lng).toBeLessThanOrEqual(44.9);
      }
    }
  });
  it('tüm durum/öncelikler, geçmiş/gelecek tarihler ve tutarlı ekip/kod alanları üretir', () => {
    const now = new Date('2026-12-03T10:00:00Z');
    const chain = {
      reason: 'ARZ-01',
      cause: 'SBP-01',
      root: 'KNK-01',
      resolution: 'CZM-01',
    };
    const orders = Array.from({ length: 100 }, (_, i) =>
      makeDemoOrder(i, [7, 9], [chain], now, () => (i % 2 === 0 ? 0.1 : 0.9)),
    );
    expect(new Set(orders.map((order) => order.status)).size).toBe(5);
    expect(new Set(orders.map((order) => order.priority)).size).toBe(4);
    expect(new Set(orders.map((order) => order.teamId))).toEqual(
      new Set([null, 7, 9]),
    );
    for (const status of [
      WorkOrderStatus.OPEN,
      WorkOrderStatus.ASSIGNED,
      WorkOrderStatus.IN_PROGRESS,
    ]) {
      const subset = orders.filter((order) => order.status === status);
      expect(subset.some((order) => new Date(order.dueAt) < now)).toBe(true);
      expect(subset.some((order) => new Date(order.dueAt) > now)).toBe(true);
    }
    for (const order of orders) {
      expect(order.teamId === null).toBe(order.status === WorkOrderStatus.OPEN);
      if (order.status === WorkOrderStatus.COMPLETED)
        expect(order).toMatchObject(chain);
    }
  });
});
