import { FAULT_CODE_VALUES, FAULT_CODE_VERSIONS } from '../fault-codes.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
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
  @ApiPropertyOptional({ enum: FAULT_CODE_VALUES.reasonCode, nullable: true })
  @IsOptional()
  @IsIn(FAULT_CODE_VALUES.reasonCode)
  reasonCode?: string | null;
  @ApiPropertyOptional({ enum: FAULT_CODE_VALUES.causeCode, nullable: true })
  @IsOptional()
  @IsIn(FAULT_CODE_VALUES.causeCode)
  causeCode?: string | null;
  @ApiPropertyOptional({
    enum: FAULT_CODE_VALUES.rootCauseCode,
    nullable: true,
  })
  @IsOptional()
  @IsIn(FAULT_CODE_VALUES.rootCauseCode)
  rootCauseCode?: string | null;
  @ApiPropertyOptional({
    enum: FAULT_CODE_VALUES.resolutionCode,
    nullable: true,
  })
  @IsOptional()
  @IsIn(FAULT_CODE_VALUES.resolutionCode)
  resolutionCode?: string | null;
}
