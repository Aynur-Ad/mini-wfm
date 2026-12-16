import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { StockService } from './stock.service.js';
import type { StockChange, MovementQuery } from './stock.service.js';
@Controller()
export class StockController {
  constructor(private readonly s: StockService) {}
  @MessagePattern<string>('stockMove') move(
    @Payload() p: { type: 'IN' | 'OUT' | 'TRANSFER'; data: StockChange },
  ) {
    return this.s.move(p.type, p.data);
  }
  @MessagePattern<string>('warehouseStock') stock(
    @Payload() p: { id: number; q: Parameters<StockService['stock']>[1] },
  ) {
    return this.s.stock(p.id, p.q);
  }
  @MessagePattern<string>('stockMovements') movements(
    @Payload() q: MovementQuery,
  ) {
    return this.s.movements(q);
  }
}
