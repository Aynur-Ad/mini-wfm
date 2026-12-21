import { NotificationOutboxModule } from '../common/outbox/notification-outbox.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { WorkOrderAttachment } from './entities/work-order-attachment.entity.js';
import { AttachmentsController } from './attachments.controller.js';
import { AttachmentsService } from './attachments.service.js';
import { AttachmentStorage } from './attachment-storage.js';
import { WorkOrderComment } from './entities/work-order-comment.entity.js';
import { CommentsController } from './comments.controller.js';
import { CommentsService } from './comments.service.js';
import { ZonesModule } from '../zones/zones.module.js';
import {
  WorkOrderReason,
  WorkOrderCause,
  WorkOrderRootCause,
  WorkOrderResolution,
} from './entities/work-order-codes.entity.js';
import { CatalogMetadata } from './entities/catalog-metadata.entity.js';
import { CatalogFilter } from './entities/catalog-filter.entity.js';
import { WorkOrderMapService } from './work-order-map.service.js';
import { WorkOrderMapController } from './work-order-map.controller.js';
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
    NotificationOutboxModule,
    ZonesModule,
    InventoryModule,
    TypeOrmModule.forFeature([
      WorkOrder,
      WorkOrderComment,
      WorkOrderAttachment,
      WorkOrderStatusHistory,
      CatalogFilter,
      CatalogMetadata,
      WorkOrderReason,
      WorkOrderCause,
      WorkOrderRootCause,
      WorkOrderResolution,
    ]),
  ],
  controllers: [
    CommentsController,
    AttachmentsController,
    WorkOrderMapController,
    FailureCodesController,
    WorkOrdersController,
    TeamSuggestionsController,
  ],
  providers: [
    CommentsService,
    AttachmentsService,
    AttachmentStorage,
    WorkOrderMapService,
    FailureCatalogService,
    OverdueWorkOrdersService,
    WorkOrdersService,
    TeamSuggestionsService,
    WorkOrderEventsPublisher,
  ],
})
export class WorkOrdersModule {}
