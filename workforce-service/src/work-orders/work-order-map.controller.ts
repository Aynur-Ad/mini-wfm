import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { WorkOrderMapService } from './work-order-map.service.js';
import type {
  QueryNearbyWorkOrdersDto,
  QueryWorkOrderMapDto,
} from './dto/query-work-order-map.dto.js';

@Controller()
export class WorkOrderMapController {
  constructor(private readonly mapService: WorkOrderMapService) {}
  @MessagePattern('findWorkOrdersMap')
  map(@Payload() dto: QueryWorkOrderMapDto) {
    return this.mapService.map(dto);
  }
  @MessagePattern('findNearbyWorkOrders')
  nearby(@Payload() dto: QueryNearbyWorkOrdersDto) {
    return this.mapService.nearby(dto);
  }
}
