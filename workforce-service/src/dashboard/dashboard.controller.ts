import { Controller } from '@nestjs/common';
import { MessagePattern } from '@nestjs/microservices';
import { DashboardService } from './dashboard.service.js';
@Controller()
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @MessagePattern('buildDashboardSummary') summary() {
    return this.dashboard.buildSummary(new Date());
  }
}
