import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { PointDto } from '../common/geo/point.dto.js';
import { normalizeGeocodeQuery } from './geocode-model.js';

export class GeocodeQueryDto {
  @ApiProperty({
    example: 'Bağdat Caddesi, Kadıköy',
    minLength: 3,
    maxLength: 200,
    description: 'Adres; boşluklar ve Türkçe harfler normalize edilir.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? normalizeGeocodeQuery(value) : value,
  )
  @IsString()
  @Length(3, 200)
  q: string;
}
export class GeocodeResultDto {
  @ApiProperty() label: string;
  @ApiProperty({ type: PointDto }) location: PointDto;
}
export class GeocodeResponseDto {
  @ApiProperty({ type: GeocodeResultDto, isArray: true, maxItems: 5 })
  results: GeocodeResultDto[];
  @ApiProperty({ enum: ['cache', 'provider'] }) source: 'cache' | 'provider';
}
