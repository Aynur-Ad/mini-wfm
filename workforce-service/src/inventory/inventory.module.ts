import { StockService } from './stock.service.js';
import { StockController } from './stock.controller.js';
import { Module } from '@nestjs/common';
import { DefinitionsService } from './definitions.service.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
import { InventoryController } from './inventory.controller.js';
@Module({
  providers: [DefinitionsService, InventoryEventsPublisher, StockService],
  controllers: [InventoryController, StockController],
  exports: [DefinitionsService, InventoryEventsPublisher, StockService],
})
export class InventoryModule {}
