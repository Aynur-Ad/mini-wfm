import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNumber,
  IsOptional,
  Max,
  Min,
  Validate,
  ValidatorConstraint,
} from 'class-validator';
import type {
  ValidationArguments,
  ValidatorConstraintInterface,
} from 'class-validator';
import { parseMapBounds } from '../../common/geo/map-bounds.js';
import { QueryWorkOrdersDto } from './query-work-orders.dto.js';

@ValidatorConstraint({ name: 'mapBounds', async: false })
export class MapBoundsConstraint implements ValidatorConstraintInterface {
  validate(value: unknown) {
    try {
      parseMapBounds(value);
      return true;
    } catch {
      return false;
    }
  }
  defaultMessage(args: ValidationArguments) {
    try {
      parseMapBounds(args.value);
    } catch (error) {
      if (error instanceof Error) return error.message;
    }
    return 'Geçersiz bbox';
  }
}

export class QueryWorkOrderMapDto extends PickType(QueryWorkOrdersDto, [
  'status',
  'priority',
  'teamId',
  'overdue',
] as const) {
  @ApiProperty({
    example: '29.00,40.97,29.06,41.02',
    description:
      'minLng,minLat,maxLng,maxLat. Sınırlar Türkiye kutusunda ve her eksende en fazla 1 derece olmalı.',
  })
  @Validate(MapBoundsConstraint)
  bbox: string;
}

const queryNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;

export class QueryNearbyWorkOrdersDto {
  @ApiProperty({ example: 41.037, minimum: 35.8, maximum: 42.2 })
  @Transform(queryNumber)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(35.8, { message: 'Konum Türkiye sınırları dışında' })
  @Max(42.2, { message: 'Konum Türkiye sınırları dışında' })
  lat: number;

  @ApiProperty({ example: 28.9857, minimum: 25.6, maximum: 44.9 })
  @Transform(queryNumber)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(25.6, { message: 'Konum Türkiye sınırları dışında' })
  @Max(44.9, { message: 'Konum Türkiye sınırları dışında' })
  lng: number;

  @ApiPropertyOptional({
    default: 5000,
    minimum: 1,
    maximum: 50000,
    description: 'Metre cinsinden arama yarıçapı',
  })
  @IsOptional()
  @Transform(queryNumber)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(50000)
  radius: number = 5000;
}
