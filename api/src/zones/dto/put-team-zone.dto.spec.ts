import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { PutTeamZoneDto } from './put-team-zone.dto.js';
describe('Bölge gövdesi', () => {
  it('GeoJSON nesnesini kabul eder', () =>
    expect(
      validateSync(
        plainToInstance(PutTeamZoneDto, {
          area: {
            type: 'Polygon',
            coordinates: [
              [
                [29, 41],
                [29.01, 41],
                [29.01, 41.01],
                [29, 41],
              ],
            ],
          },
        }),
      ),
    ).toEqual([]));
  it.each([
    {},
    { area: null },
    { area: 'DROP TABLE team' },
    { area: { type: 'MultiPolygon', coordinates: [] } },
  ])('geçersiz gövdeyi reddeder: %j', (body) =>
    expect(
      validateSync(plainToInstance(PutTeamZoneDto, body)).length,
    ).toBeGreaterThan(0),
  );
});
