import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsString,
  IsBoolean,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
const text = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
export class CatalogMutationDto {
  @ApiProperty({ enum: ['add', 'edit', 'delete', 'reset'] })
  @IsIn(['add', 'edit', 'delete', 'reset'])
  kind: 'add' | 'edit' | 'delete' | 'reset';
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedRevision: number;
  @ApiPropertyOptional({
    enum: ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'],
  })
  @ValidateIf((dto: CatalogMutationDto) => dto.kind === 'add')
  @IsIn(['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'])
  field?: string;
  @ApiPropertyOptional({ nullable: true })
  @ValidateIf(
    (dto: CatalogMutationDto, value: unknown) =>
      dto.kind === 'add' && value !== null,
  )
  @IsString()
  @Matches(/^(ARZ|SBP|KNK)-[A-Z0-9]{2}$/)
  parentId?: string | null;
  @ApiPropertyOptional()
  @ValidateIf(
    (dto: CatalogMutationDto) => dto.kind === 'edit' || dto.kind === 'delete',
  )
  @IsString()
  @Matches(/^(ARZ|SBP|KNK|CZM)-[A-Z0-9]{2}$/)
  id?: string;
  @ApiPropertyOptional()
  @Transform(upper)
  @ValidateIf(
    (dto: CatalogMutationDto, value: unknown) =>
      dto.kind === 'add' || (dto.kind === 'edit' && value !== undefined),
  )
  @IsString()
  @Matches(/^(ARZ|SBP|KNK|CZM)-[A-Z0-9]{2}$/)
  code?: string;
  @ApiPropertyOptional({ maxLength: 240 })
  @Transform(text)
  @ValidateIf(
    (dto: CatalogMutationDto, value: unknown) =>
      dto.kind === 'add' || (dto.kind === 'edit' && value !== undefined),
  )
  @IsString()
  @MaxLength(240)
  description?: string;
  @ApiPropertyOptional({ maxLength: 240 })
  @ValidateIf(
    (dto: CatalogMutationDto, value: unknown) =>
      (dto.kind === 'add' || dto.kind === 'edit') && value !== undefined,
  )
  @IsString()
  @MaxLength(240)
  descriptionEn?: string;
  @ApiPropertyOptional({ nullable: true, maxLength: 100 })
  @Transform(upper)
  @ValidateIf(
    (_dto: CatalogMutationDto, value: unknown) =>
      value !== undefined && value !== null,
  )
  @IsString()
  @MaxLength(100)
  mappingCode?: string | null;
  @ApiPropertyOptional()
  @ValidateIf((_dto: CatalogMutationDto, value: unknown) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
export class UpdateWorkOrderCodeDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedRevision: number;
  @ApiPropertyOptional()
  @Transform(upper)
  @ValidateIf((_dto: UpdateWorkOrderCodeDto, v: unknown) => v !== undefined)
  @IsString()
  @Matches(/^(ARZ|SBP|KNK|CZM)-[A-Z0-9]{2}$/)
  code?: string;
  @ApiPropertyOptional({ maxLength: 240 })
  @Transform(text)
  @ValidateIf((_dto: UpdateWorkOrderCodeDto, v: unknown) => v !== undefined)
  @IsString()
  @MaxLength(240)
  name?: string;
  @ApiPropertyOptional({ maxLength: 240 })
  @Transform(text)
  @ValidateIf((_dto: UpdateWorkOrderCodeDto, v: unknown) => v !== undefined)
  @IsString()
  @MaxLength(240)
  nameEn?: string;
  @ApiPropertyOptional({ nullable: true, maxLength: 100 })
  @Transform(upper)
  @ValidateIf(
    (_dto: UpdateWorkOrderCodeDto, v: unknown) => v !== undefined && v !== null,
  )
  @IsString()
  @MaxLength(100)
  mapping_code?: string | null;
  @ApiPropertyOptional()
  @ValidateIf((_dto: UpdateWorkOrderCodeDto, v: unknown) => v !== undefined)
  @IsBoolean()
  is_active?: boolean;
}
