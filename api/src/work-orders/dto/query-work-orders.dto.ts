import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsISO8601,
  Matches,
  IsString,
  MaxLength,
  Max,
  Min,
} from 'class-validator';
import { WorkOrderPriority, WorkOrderStatus } from '../work-order.enums.js';

export class QueryWorkOrdersDto {
  @ApiPropertyOptional({
    maxLength: 6000,
    description:
      'Sayfalama öncesi filtre ve sıralama (JSON). Örnek: {"sort":"order","direction":"asc"}. Kullanılmıyorsa boş bırakın.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(6000)
  table?: string;

  @ApiPropertyOptional({
    example: '2026-12-15',
    description: 'Türkiye saatine göre tamamlanma günü (durum geçmişinden)',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  completedOn?: string;

  @ApiPropertyOptional({ type: 'integer', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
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

  @ApiPropertyOptional({
    description: 'Kod veya başlıkta büyük/küçük harf duyarsız arama',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    enum: WorkOrderStatus,
    isArray: true,
    description: 'Tek veya tekrarlı parametre: status=OPEN&status=ASSIGNED',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value : [value],
  )
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(WorkOrderStatus, { each: true })
  status?: WorkOrderStatus[];

  @ApiPropertyOptional({ enum: WorkOrderPriority })
  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  teamId?: number;

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'true: yalnız gecikmiş ve kapanmamış kayıtlar. false/gönderilmez: ek filtre yok.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  overdue?: boolean;

  @ApiPropertyOptional({
    enum: ['createdAt', 'dueAt', 'priority'],
    default: 'createdAt',
  })
  @IsOptional()
  @IsIn(['createdAt', 'dueAt', 'priority'])
  sortBy: 'createdAt' | 'dueAt' | 'priority' = 'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}
