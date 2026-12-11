import { ApiProperty } from '@nestjs/swagger';
import { PointDto } from '../../common/geo/point.dto.js';
import { WorkOrderPriority, WorkOrderStatus } from '../work-order.enums.js';

export class WorkOrderMapItemDto {
  @ApiProperty() id: number;
  @ApiProperty() code: string;
  @ApiProperty() title: string;
  @ApiProperty({ enum: WorkOrderPriority }) priority: WorkOrderPriority;
  @ApiProperty({ enum: WorkOrderStatus }) status: WorkOrderStatus;
  @ApiProperty({ type: Number, nullable: true }) teamId: number | null;
  @ApiProperty({ type: String, format: 'date-time' }) dueAt: string;
  @ApiProperty({ type: PointDto }) location: PointDto;
  @ApiProperty({ type: String, nullable: true }) address: string | null;
  @ApiProperty() isOverdue: boolean;
}
export class WorkOrderMapDto {
  @ApiProperty({ type: WorkOrderMapItemDto, isArray: true, maxItems: 2000 })
  items: WorkOrderMapItemDto[];
  @ApiProperty() truncated: boolean;
}
export class NearbyWorkOrderItemDto extends WorkOrderMapItemDto {
  @ApiProperty({
    description: 'Arama noktasına kuş uçuşu mesafe, metre',
    minimum: 0,
  })
  distanceM: number;
}
export class NearbyWorkOrdersDto {
  @ApiProperty({ type: NearbyWorkOrderItemDto, isArray: true, maxItems: 50 })
  items: NearbyWorkOrderItemDto[];
}
