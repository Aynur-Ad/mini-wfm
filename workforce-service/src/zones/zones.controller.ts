import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ZonesService } from './zones.service.js';
@Controller()
export class ZonesController {
  constructor(private readonly zones: ZonesService) {}
  @MessagePattern('listTeamZones') list() {
    return this.zones.list();
  }
  @MessagePattern('getTeamZone') get(@Payload() teamId: number) {
    return this.zones.get(teamId);
  }
  @MessagePattern('putTeamZone') put(
    @Payload() dto: { teamId: number; area: unknown },
  ) {
    return this.zones.put(dto.teamId, dto.area);
  }
  @MessagePattern('deleteTeamZone') remove(@Payload() teamId: number) {
    return this.zones.remove(teamId);
  }
}
