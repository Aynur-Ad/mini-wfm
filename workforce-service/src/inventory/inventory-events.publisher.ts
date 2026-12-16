import { Injectable, Logger } from '@nestjs/common';
// MWFM-69 wires the durable RabbitMQ projection. Calls already occur after commit.
@Injectable()
export class InventoryEventsPublisher {
  private readonly logger = new Logger(InventoryEventsPublisher.name);
  async changed(_kind: string, _id: number): Promise<void> {
    this.logger.debug('Envanter tanımı kaydedildi');
  }
}
