import { GraphExportService } from './graph-export.service.js';
import { WorkOrderMaterialsService } from './work-order-materials.service.js';
import { WorkOrderMaterialsController } from './work-order-materials.controller.js';
import { StockService } from './stock.service.js';
import { StockController } from './stock.controller.js';
import { Module } from '@nestjs/common';
import { DefinitionsService } from './definitions.service.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
import { InventoryController } from './inventory.controller.js';
@Module({
  providers: [
    GraphExportService,
    DefinitionsService,
    InventoryEventsPublisher,
    StockService,
    WorkOrderMaterialsService,
  ],
  controllers: [
    InventoryController,
    StockController,
    WorkOrderMaterialsController,
  ],
  exports: [DefinitionsService, InventoryEventsPublisher, StockService],
})
export class InventoryModule {}
