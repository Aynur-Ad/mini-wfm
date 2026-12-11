import { ApiProperty } from '@nestjs/swagger';
import { IsDefined, Validate, ValidatorConstraint } from 'class-validator';
import type {
  ValidationArguments,
  ValidatorConstraintInterface,
} from 'class-validator';
import { normalizePolygon } from '../../common/geo/polygon.js';
import type { GeoPolygon } from '../../common/geo/polygon.js';
@ValidatorConstraint({ name: 'geoPolygon', async: false })
export class GeoPolygonConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    try {
      normalizePolygon(value);
      return true;
    } catch {
      return false;
    }
  }
  defaultMessage(args: ValidationArguments): string {
    try {
      normalizePolygon(args.value);
    } catch (error) {
      return error instanceof Error ? error.message : 'Geçersiz poligon';
    }
    return 'Geçersiz poligon';
  }
}
export class PutTeamZoneDto {
  @ApiProperty({
    type: 'object',
    required: ['type', 'coordinates'],
    properties: {
      type: { type: 'string', enum: ['Polygon'] },
      coordinates: {
        type: 'array',
        items: {
          type: 'array',
          items: {
            type: 'array',
            minItems: 2,
            maxItems: 2,
            items: { type: 'number' },
          },
        },
      },
    },
    example: {
      type: 'Polygon',
      coordinates: [
        [
          [29, 41],
          [29.01, 41],
          [29.01, 41.01],
          [29, 41.01],
          [29, 41],
        ],
      ],
    },
  })
  @IsDefined()
  @Validate(GeoPolygonConstraint)
  area: GeoPolygon;
}
