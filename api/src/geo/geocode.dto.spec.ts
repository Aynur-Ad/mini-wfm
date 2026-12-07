import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { GeocodeQueryDto } from './geocode.dto.js';
describe('Adres arama query doğrulaması', () => {
  it.each(['abc', 'a'.repeat(200), '   İSTİKLAL   CADDESİ  '])(
    'geçerli q: %j',
    (q) => {
      const dto = plainToInstance(GeocodeQueryDto, { q });
      expect(validateSync(dto)).toEqual([]);
    },
  );
  it('normalizasyon HTTP query üzerinde de uygulanır', () => {
    expect(plainToInstance(GeocodeQueryDto, { q: '  KIRIKKALE  ' }).q).toBe(
      'kırıkkale',
    );
  });
  it.each([undefined, null, 1, '', '   ', 'ab', 'a'.repeat(201), ['a', 'b']])(
    'geçersiz q reddedilir: %j',
    (q) => {
      expect(
        validateSync(plainToInstance(GeocodeQueryDto, { q })).length,
      ).toBeGreaterThan(0);
    },
  );
});
