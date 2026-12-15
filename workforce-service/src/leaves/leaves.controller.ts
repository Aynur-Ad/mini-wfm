import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { LeavesService } from './leaves.service.js';
import type { LeaveQuery } from './leaves.service.js';
@Controller()
export class LeavesController {
  constructor(private readonly leaves: LeavesService) {}
  @MessagePattern('listLeaves') list(@Payload() d: LeaveQuery) {
    return this.leaves.list(d);
  }
  @MessagePattern('findLeave') find(@Payload() id: number) {
    return this.leaves.find(id);
  }
  @MessagePattern('createLeave') create(
    @Payload() d: Parameters<LeavesService['create']>[0],
  ) {
    return this.leaves.create(d);
  }
  @MessagePattern('decideLeave') decide(
    @Payload()
    d: {
      id: number;
      action: 'approve' | 'reject' | 'cancel';
      note?: string;
    },
  ) {
    return this.leaves.decide(d.id, d.action, d.note);
  }
}
