import { Module } from '@nestjs/common';
import { DefinitionsService } from './definitions.service.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
import { InventoryController } from './inventory.controller.js';
@Module({
  providers: [DefinitionsService, InventoryEventsPublisher],
  controllers: [InventoryController],
  exports: [DefinitionsService, InventoryEventsPublisher],
})
export class InventoryModule {}
