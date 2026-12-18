import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  Min,
  Max,
  ValidateIf,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateTeamDto {
  @ApiProperty({
    description: 'Ekibin benzersiz adı (zorunlu, en fazla 200 karakter)',
    example: 'Backend Geliştirme Ekibi',
    maxLength: 200,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Ekip adı metin (string) olmalıdır' })
  @IsNotEmpty({ message: 'Ekip adı boş bırakılamaz' })
  @MaxLength(200, { message: 'Ekip adı en fazla 200 karakter olabilir' })
  name: string;

  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'integer', minimum: 1, maximum: 2147483647 },
    uniqueItems: true,
    description:
      'Ekip kurulurken atanacak aktif ve ekipsiz personel kimlikleri. Boş bırakılabilir.',
  })
  @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(2147483647, { each: true })
  memberIds?: number[];

  @ApiPropertyOptional({
    description: 'Ekibin görev tanımı ve açıklaması (opsiyonel)',
    example: 'Mikroservislerin geliştirilmesinden sorumlu ekip',
  })
  @IsOptional()
  @IsString({ message: 'Açıklama metin (string) olmalıdır' })
  description?: string;
}
