import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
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
  @ValidateIf(
    (dto: CatalogMutationDto) => dto.kind === 'add' || dto.kind === 'edit',
  )
  @IsString()
  @Matches(/^(ARZ|SBP|KNK|CZM)-[A-Z0-9]{2}$/)
  code?: string;
  @ApiPropertyOptional({ maxLength: 240 })
  @ValidateIf(
    (dto: CatalogMutationDto) => dto.kind === 'add' || dto.kind === 'edit',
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
}
