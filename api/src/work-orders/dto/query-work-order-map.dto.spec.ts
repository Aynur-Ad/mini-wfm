import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import {
  QueryNearbyWorkOrdersDto,
  QueryWorkOrderMapDto,
} from './query-work-order-map.dto.js';

describe('MWFM-48 query DTO', () => {
  it('bbox ve bütün filtreleri dönüştürür; sayfalama alanı eklemez', () => {
    const dto = plainToInstance(QueryWorkOrderMapDto, {
      bbox: '29.00,40.97,29.06,41.02',
      status: 'OPEN',
      priority: 'HIGH',
      teamId: '2',
      overdue: 'false',
    });
    expect(validateSync(dto)).toEqual([]);
    expect(dto).toMatchObject({ status: ['OPEN'], teamId: 2, overdue: false });
    expect(dto).not.toHaveProperty('page');
    expect(dto).not.toHaveProperty('limit');
  });
  it.each([
    '25.6,35.8,26.6,36.8',
    '43.9,41.2,44.9,42.2',
    '29,41,30,42',
    ' 29.00, 40.97, 29.06, 41.02 ',
  ])('sınırdaki veya boşluk içeren geçerli bbox: %s', (bbox) => {
    expect(
      validateSync(plainToInstance(QueryWorkOrderMapDto, { bbox })),
    ).toEqual([]);
  });
  it.each([
    undefined,
    null,
    '',
    '29,41,30',
    '29,41,30,42,43',
    '29,,30,42',
    '29,41,NaN,42',
    '29,41,Infinity,42',
    '29,41,1e999,42',
    '30,41,29,42',
    '29,42,30,41',
    '29,41,29,42',
    '29,41,30,41',
    '40.97,29,41.02,29.06',
    '25.5,35.8,26,36',
    '44.8,41,45,41.1',
    '29,35.7,29.1,36',
    '29,42,29.1,42.3',
    '29,41,30.01,41.1',
    '29,40,29.1,41.01',
    '29,41,30;DROP TABLE x,42',
    ['29,41,30,42'],
  ])('geçersiz bbox reddedilir: %j', (bbox) => {
    expect(
      validateSync(plainToInstance(QueryWorkOrderMapDto, { bbox })).length,
    ).toBeGreaterThan(0);
  });
  it('geniş alan için istenen hata mesajı döner', () => {
    const errors = validateSync(
      plainToInstance(QueryWorkOrderMapDto, { bbox: '28,40,30,41' }),
    );
    expect(Object.values(errors[0].constraints!)).toContain(
      'Haritayı yakınlaştırın',
    );
  });
  it.each([
    { status: '' },
    { status: [] },
    { status: ['OPEN', 'INVALID'] },
    { priority: 'invalid' },
    { teamId: '0' },
    { teamId: '1.5' },
    { overdue: '1' },
    { overdue: ['true', 'false'] },
  ])('harita filtresi doğrulanır: %j', (filter) => {
    expect(
      validateSync(
        plainToInstance(QueryWorkOrderMapDto, {
          bbox: '29,41,29.1,41.1',
          ...filter,
        }),
      ).length,
    ).toBeGreaterThan(0);
  });
  it('yakınlık sorgusunda sayılar çevrilir, varsayılan yarıçap 5000 olur', () => {
    const dto = plainToInstance(QueryNearbyWorkOrdersDto, {
      lat: '41.037',
      lng: '28.9857',
    });
    expect(validateSync(dto)).toEqual([]);
    expect(dto).toMatchObject({ lat: 41.037, lng: 28.9857, radius: 5000 });
  });
  it.each(['1', '50000'])('yarıçap sınırı dahil kabul edilir: %s', (radius) => {
    expect(
      validateSync(
        plainToInstance(QueryNearbyWorkOrdersDto, {
          lat: '42.2',
          lng: '44.9',
          radius,
        }),
      ),
    ).toEqual([]);
  });
  it.each([
    { lat: undefined },
    { lng: undefined },
    { lat: '' },
    { lat: ' ' },
    { lat: 'NaN' },
    { lat: 'Infinity' },
    { lat: ['41'] },
    { lng: ['29'] },
    { lat: '28.9857', lng: '41.037' },
    { lat: '35.7' },
    { lng: '45' },
    { radius: '0' },
    { radius: '-1' },
    { radius: '50001' },
    { radius: '' },
    { radius: 'Infinity' },
    { radius: ['1000'] },
  ])('yakınlık query doğrulanır: %j', (input) => {
    expect(
      validateSync(
        plainToInstance(QueryNearbyWorkOrdersDto, {
          lat: '41.037',
          lng: '28.9857',
          ...input,
        }),
      ).length,
    ).toBeGreaterThan(0);
  });
});
