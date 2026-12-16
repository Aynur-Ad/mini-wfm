import { it, expect } from 'vitest';
import { quantity } from './rules.js';
it('PIECE rejects fractions and continuous units retain two decimals', () => {
  expect(() => quantity(2.5, 'PIECE')).toThrow();
  expect(quantity(12.5, 'METER')).toBe(12.5);
  expect(() => quantity(1.001, 'KG')).toThrow();
  expect(() => quantity(0, 'PIECE')).toThrow();
});
