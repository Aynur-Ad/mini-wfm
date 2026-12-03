import { FAULT_CODE_VERSIONS } from '../fault-codes.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PointDto } from '../../common/geo/point.dto.js';
import { Type, Transform } from 'class-transformer';
import {
  IsEnum,
  IsObject,
  ValidateNested,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { WorkOrderPriority } from '../work-order.enums.js';
export class CreateWorkOrderDto {
  @ApiPropertyOptional({
    type: PointDto,
    nullable: true,
    description: 'Türkiye içinde konum; null ile kaldırılır',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PointDto)
  location?: PointDto | null;

  @ApiPropertyOptional({ type: String, maxLength: 300, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @ApiProperty({ maxLength: 200 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;
  @ApiPropertyOptional({
    enum: WorkOrderPriority,
    default: WorkOrderPriority.MEDIUM,
  })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;
  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'Z veya açık saat farkı içeren ISO 8601; geçmişte olamaz',
  })
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/, {
    message: 'dueAt saat dilimi içermelidir',
  })
  dueAt: string;
  @ApiPropertyOptional({
    enum: FAULT_CODE_VERSIONS,
    description: 'Yeni istemciler edas-v2 göndermelidir; atlanırsa legacy-v1.',
  })
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsIn(FAULT_CODE_VERSIONS)
  faultCodeVersion?: 'legacy-v1' | 'edas-v2';
  @ApiPropertyOptional({
    type: String,
    pattern: '^ARZ-[A-Z0-9]{2}$',
    nullable: true,
  })
  @IsOptional()
  @Matches(/^ARZ-[A-Z0-9]{2}$/)
  reasonCode?: string | null;
  @ApiPropertyOptional({
    type: String,
    pattern: '^SBP-[A-Z0-9]{2}$',
    nullable: true,
  })
  @IsOptional()
  @Matches(/^SBP-[A-Z0-9]{2}$/)
  causeCode?: string | null;
  @ApiPropertyOptional({
    type: String,
    pattern: '^KNK-[A-Z0-9]{2}$',
    nullable: true,
  })
  @IsOptional()
  @Matches(/^KNK-[A-Z0-9]{2}$/)
  rootCauseCode?: string | null;
  @ApiPropertyOptional({
    type: String,
    pattern: '^CZM-[A-Z0-9]{2}$',
    nullable: true,
  })
  @IsOptional()
  @Matches(/^CZM-[A-Z0-9]{2}$/)
  resolutionCode?: string | null;
}
