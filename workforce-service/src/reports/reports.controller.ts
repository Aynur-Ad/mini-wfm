import {
  FailureAnalysisService,
  type FailureAnalysisQuery,
} from './failure-analysis.service.js';
import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { ReportsService } from './reports.service.js';

@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly failures: FailureAnalysisService,
  ) {}

  @MessagePattern('findTeamSummary')
  teamSummary(@Payload() range: { from: string; to: string }) {
    return this.reports.teamSummary(range);
  }
  @MessagePattern('findFailureAnalysis') failureAnalysis(
    @Payload() query: FailureAnalysisQuery,
  ) {
    return this.failures.analyze(query);
  }
}
