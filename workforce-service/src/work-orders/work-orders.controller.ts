import { ZonesService } from '../zones/zones.service.js';
import { QueryWorkOrdersDto } from './dto/query-work-orders.dto.js';
import { ChangeWorkOrderStatusDto } from './dto/change-work-order-status.dto.js';
import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { FailureCatalogService } from './failure-catalog.service.js';
import { WorkOrdersService } from './work-orders.service.js';
import { CreateWorkOrderDto } from './dto/create-work-order.dto.js';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto.js';
@Controller()
export class WorkOrdersController {
  constructor(
    private readonly orders: WorkOrdersService,
    private readonly catalog: FailureCatalogService,
    private readonly zones: ZonesService,
  ) {}
  @MessagePattern('createWorkOrder') async create(
    @Payload() dto: CreateWorkOrderDto,
  ) {
    return this.catalog.enrichOrder(await this.orders.create(dto));
  }
  @MessagePattern('findAllWorkOrders') async findAll(
    @Payload() dto: QueryWorkOrdersDto,
  ) {
    const page = await this.orders.findAll(dto);
    return { ...page, data: await this.catalog.enrichOrders(page.data) };
  }
  @MessagePattern('findOneWorkOrder') async findOne(@Payload() id: number) {
    const order = await this.catalog.enrichOrder(await this.orders.findOne(id));
    return Object.assign({}, order, {
      zone: await this.zones.forLocation(order.location),
    });
  }
  @MessagePattern('updateWorkOrder') async update(
    @Payload() dto: UpdateWorkOrderDto,
  ) {
    return this.catalog.enrichOrder(await this.orders.update(dto.id, dto));
  }
  @MessagePattern('changeWorkOrderStatus') async changeStatus(
    @Payload() dto: ChangeWorkOrderStatusDto,
  ) {
    return this.catalog.enrichOrder(
      await this.orders.changeStatus(dto.id, dto),
    );
  }
  @MessagePattern('findWorkOrderHistory') findHistory(@Payload() id: number) {
    return this.orders.findHistory(id);
  }
}
