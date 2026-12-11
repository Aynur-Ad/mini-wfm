import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

export class PointDto {
  @ApiProperty({ minimum: 35.8, maximum: 42.2, example: 41.037 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(35.8, { message: 'Konum Türkiye sınırları dışında' })
  @Max(42.2, { message: 'Konum Türkiye sınırları dışında' })
  lat: number;

  @ApiProperty({ minimum: 25.6, maximum: 44.9, example: 28.9857 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(25.6, { message: 'Konum Türkiye sınırları dışında' })
  @Max(44.9, { message: 'Konum Türkiye sınırları dışında' })
  lng: number;
}
