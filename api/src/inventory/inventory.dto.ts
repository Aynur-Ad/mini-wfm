import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsString,
  IsIn,
  IsInt,
  IsNumber,
  IsBoolean,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsArray,
  ArrayMaxSize,
  ValidateNested,
  ArrayUnique,
} from 'class-validator';
export class InventoryQueryDto {
  @ApiPropertyOptional({
    maxLength: 6000,
    description:
      'JSON sütun filtreleri ve sıralama. Örnek: {"filters":{}}. Filtre kullanmıyorsanız boş bırakın.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(6000)
  table?: string;

  @ApiPropertyOptional({
    type: 'integer',
    default: 1,
    minimum: 1,
    maximum: 1000000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000000)
  page: number = 1;
  @ApiPropertyOptional({
    type: 'integer',
    default: 10,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  search?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  active?: boolean;
}
export class LocationDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) lat: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) lng: number;
}
export class WarehouseDto {
  @ApiProperty() @IsString() @MaxLength(40) code: string;
  @ApiProperty() @IsString() @MaxLength(160) name: string;
  @ApiProperty() @IsIn(['CENTRAL', 'REGIONAL', 'VEHICLE']) type: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) teamId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => LocationDto)
  location?: LocationDto;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
export class MaterialDto {
  @ApiProperty() @IsString() @MaxLength(40) code: string;
  @ApiProperty() @IsString() @MaxLength(160) name: string;
  @ApiProperty() @IsIn(['PIECE', 'METER', 'KG']) unit: string;
  @ApiProperty() @IsBoolean() isKit: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
export class LinkDto {
  @ApiProperty() @IsInt() @Min(1) toWarehouseId: number;
  @ApiProperty()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.5)
  @Max(72)
  transferHours: number;
}
export class LinksDto {
  @ApiProperty({ type: [LinkDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => LinkDto)
  items: LinkDto[];
}
export class ComponentDto {
  @ApiProperty() @IsInt() @Min(1) componentId: number;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) quantity: number;
}
export class ComponentsDto {
  @ApiProperty({ type: [ComponentDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ComponentDto)
  items: ComponentDto[];
}
export class SubstitutesDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(500)
  @IsInt({ each: true })
  @Min(1, { each: true })
  ids: number[];
}
