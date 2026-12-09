import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { LiveService } from './live.service.js';
import type { RecordLocation } from './live.service.js';
@Controller()
export class LiveController {
  constructor(private readonly live: LiveService) {}
  @MessagePattern('recordStaffLocation') record(
    @Payload() dto: RecordLocation & { userId: number },
  ) {
    return this.live.record(dto.userId, dto);
  }
  @MessagePattern('listLiveLocations') locations(
    @Payload() dto: { teamId?: number },
  ) {
    return this.live.locations(dto.teamId);
  }
  @MessagePattern('nearbyStaff') nearby(
    @Payload() dto: { orderId: number; radius?: number },
  ) {
    return this.live.nearby(dto.orderId, dto.radius);
  }
}
