import { it, expect } from 'vitest';
import { explodeKit } from './explode-kit.js';
it('nested kits, shared leaves, immutable inputs and terminating cycles', () => {
  const c = new Map([
    [
      5,
      Object.freeze([
        { componentId: 1, quantity: 4 },
        { componentId: 2, quantity: 1 },
      ]),
    ],
    [
      6,
      Object.freeze([
        { componentId: 5, quantity: 2 },
        { componentId: 3, quantity: 50 },
      ]),
    ],
  ]);
  const before = JSON.stringify([...c]);
  expect(explodeKit(6, 1, c)).toEqual([
    { materialId: 1, quantity: 8 },
    { materialId: 2, quantity: 2 },
    { materialId: 3, quantity: 50 },
  ]);
  expect(explodeKit(6, 3, c)).toEqual([
    { materialId: 1, quantity: 24 },
    { materialId: 2, quantity: 6 },
    { materialId: 3, quantity: 150 },
  ]);
  expect(explodeKit(1, 2, c)).toEqual([{ materialId: 1, quantity: 2 }]);
  expect(JSON.stringify([...c])).toBe(before);
  expect(() =>
    explodeKit(1, 1, new Map([[1, [{ componentId: 1, quantity: 1 }]]])),
  ).toThrow('döngü');
});
