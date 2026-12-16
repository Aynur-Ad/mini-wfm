import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { WorkOrderMaterialsService } from './work-order-materials.service.js';
@Controller()
export class WorkOrderMaterialsController {
  constructor(private readonly s: WorkOrderMaterialsService) {}
  @MessagePattern<string>('listOrderMaterials') list(@Payload() id: number) {
    return this.s.list(id);
  }
  @MessagePattern<string>('saveOrderMaterials') save(
    @Payload()
    p: {
      id: number;
      items: { materialId: number; quantity: number }[];
    },
  ) {
    return this.s.save(p.id, p.items);
  }
  @MessagePattern<string>('consumeOrderMaterials') consume(
    @Payload()
    p: {
      id: number;
      data: { materialId: number; quantity: number };
    },
  ) {
    return this.s.consume(p.id, p.data);
  }
}
