import { FailureCodeCatalog } from './entities/failure-code-catalog.entity.js';
import { FailureCatalogService } from './failure-catalog.service.js';
import { FailureCodesController } from './failure-codes.controller.js';
import { OverdueWorkOrdersService } from './overdue-work-orders.service.js';
import { TeamSuggestionsController } from './team-suggestions.controller.js';
import { TeamSuggestionsService } from './team-suggestions.service.js';
import { WorkOrderStatusHistory } from './entities/work-order-status-history.entity.js';
import { Module } from '@nestjs/common';
import { WorkOrderEventsPublisher } from './events/work-order-events.publisher.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkOrder } from './entities/work-order.entity.js';
import { WorkOrdersController } from './work-orders.controller.js';
import { WorkOrdersService } from './work-orders.service.js';
@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkOrder,
      WorkOrderStatusHistory,
      FailureCodeCatalog,
    ]),
  ],
  controllers: [
    FailureCodesController,
    WorkOrdersController,
    TeamSuggestionsController,
  ],
  providers: [
    FailureCatalogService,
    OverdueWorkOrdersService,
    WorkOrdersService,
    TeamSuggestionsService,
    WorkOrderEventsPublisher,
  ],
})
export class WorkOrdersModule {}
