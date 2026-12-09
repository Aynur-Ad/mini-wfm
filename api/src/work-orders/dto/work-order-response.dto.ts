import { ZoneMatchDto } from '../../zones/dto/team-zone-response.dto.js';
import { PointDto } from '../../common/geo/point.dto.js';
import { ApiProperty } from '@nestjs/swagger';
import { WorkOrderPriority, WorkOrderStatus } from '../work-order.enums.js';
export class WorkOrderResponseDto {
  @ApiProperty({
    type: ZoneMatchDto,
    nullable: true,
    required: false,
    description:
      'İş emri detayında, konumu kapsayan bölge. Ortak sınırda küçük ekip ID seçilir.',
  })
  zone?: ZoneMatchDto | null;
  @ApiProperty({ type: PointDto, nullable: true }) location: PointDto | null;
  @ApiProperty({ type: String, nullable: true, maxLength: 300 }) address:
    string | null;
  @ApiProperty() id: number;
  @ApiProperty({ example: 'IE-2026-00001' }) code: string;
  @ApiProperty() title: string;
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ enum: WorkOrderPriority }) priority: WorkOrderPriority;
  @ApiProperty({ enum: WorkOrderStatus }) status: WorkOrderStatus;
  @ApiProperty({ type: Number, nullable: true }) teamId: number | null;
  @ApiProperty({ type: String, format: 'date-time' }) dueAt: string;
  @ApiProperty() version: number;
  @ApiProperty() createdById: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt: string;
  @ApiProperty({ enum: ['legacy-v1', 'edas-v2'] }) faultCodeVersion: string;
  @ApiProperty({ type: String, pattern: '^ARZ-[A-Z0-9]{2}$', nullable: true })
  reasonCode: string | null;
  @ApiProperty({ type: String, pattern: '^SBP-[A-Z0-9]{2}$', nullable: true })
  causeCode: string | null;
  @ApiProperty({ type: String, pattern: '^KNK-[A-Z0-9]{2}$', nullable: true })
  rootCauseCode: string | null;
  @ApiProperty({ type: String, pattern: '^CZM-[A-Z0-9]{2}$', nullable: true })
  resolutionCode: string | null;
  @ApiProperty({ type: String, nullable: true })
  reasonMappingCode: string | null;
  @ApiProperty({ type: String, nullable: true })
  causeMappingCode: string | null;
  @ApiProperty({ type: String, nullable: true })
  rootCauseMappingCode: string | null;
  @ApiProperty({ type: String, nullable: true })
  resolutionMappingCode: string | null;
}
