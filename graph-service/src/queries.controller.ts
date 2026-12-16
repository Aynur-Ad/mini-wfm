import { Controller } from "@nestjs/common";
import { MessagePattern, Payload } from "@nestjs/microservices";
import { GraphQueries } from "./queries.js";
@Controller()
export class QueriesController {
  constructor(private readonly q: GraphQueries) {}
  @MessagePattern<string>("materialBom") bom(
    @Payload() p: { id: number; quantity: number },
  ) {
    return this.q.bom(p.id, p.quantity);
  }
  @MessagePattern<string>("materialImpact") impact(@Payload() id: number) {
    return this.q.impact(id);
  }
  @MessagePattern<string>("materialSources") sources(
    @Payload() p: { id: number; teamId: number | null },
  ) {
    return this.q.sources(p.id, p.teamId);
  }
}
