import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { PointDto } from '../common/geo/point.dto.js';
export class RecordLocationDto extends PointDto {
  @ApiProperty({
    example: '2026-12-09T10:00:00.000Z',
    description:
      'Konumun alındığı an; saat dilimi zorunlu. Şu andan en fazla 1 dakika ileride olabilir.',
  })
  @IsISO8601({ strict: true })
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/,
    {
      message:
        'recordedAt saat dilimi içeren ISO 8601 biçiminde olmalı (ör. 2026-12-09T10:00:00.000Z)',
    },
  )
  recordedAt: string;
}
const queryNumber = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
export class LiveLocationsQueryDto {
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Transform(queryNumber)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  teamId?: number;
}
export class NearbyStaffQueryDto {
  @ApiPropertyOptional({
    default: 5000,
    minimum: 1,
    maximum: 50000,
    description: 'Metre cinsinden yarıçap',
  })
  @IsOptional()
  @Transform(queryNumber)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  @Max(50000)
  radius: number = 5000;
}
export class LocationUpdatedDto {
  @ApiProperty() updated: boolean;
}
export class LiveLocationDto {
  @ApiProperty() id: number;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty({ type: Number, nullable: true }) teamId: number | null;
  @ApiProperty({ type: String, nullable: true }) teamName: string | null;
  @ApiProperty({ type: PointDto }) location: PointDto;
  @ApiProperty({ format: 'date-time' }) recordedAt: string;
}
export class NearbyStaffDto extends LiveLocationDto {
  @ApiProperty({ description: 'Metre cinsinden mesafe' }) distanceM: number;
}
