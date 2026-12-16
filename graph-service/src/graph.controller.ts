import { Controller, Logger } from "@nestjs/common";
import {
  EventPattern,
  MessagePattern,
  Payload,
  Ctx,
  RmqContext,
  RpcException,
} from "@nestjs/microservices";
import { Projection, validEvent } from "./projection.js";
import type { InventoryEvent } from "./projection.js";
@Controller()
export class GraphController {
  private readonly logger = new Logger(GraphController.name);
  constructor(private readonly projection: Projection) {}
  @EventPattern<string[]>([
    "warehouseChanged",
    "warehouseLinksChanged",
    "materialChanged",
    "materialComponentsChanged",
    "materialSubstitutesChanged",
    "stockChanged",
    "workOrderMaterialsChanged",
  ])
  async event(@Payload() e: unknown, @Ctx() context: RmqContext) {
    const channel = context.getChannelRef(),
      message = context.getMessage();
    if (!validEvent(e)) {
      channel.nack(message, false, false);
      this.logger.warn("Geçersiz envanter olayı reddedildi");
      return;
    }
    try {
      await this.projection.apply(e);
      channel.ack(message);
    } catch {
      channel.nack(message, false, true);
      this.logger.error("Graf güncellenemedi; olay yeniden kuyruğa alındı");
    }
  }
  @MessagePattern<string>("rebuildInventoryGraph") async rebuild(
    @Payload() e: InventoryEvent[],
  ) {
    try {
      return await this.projection.rebuild(e);
    } catch {
      throw new RpcException({
        statusCode: 503,
        message: "Graf yeniden oluşturulamadı",
      });
    }
  }
}
