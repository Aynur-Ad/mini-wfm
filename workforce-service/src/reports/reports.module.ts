import { FailureAnalysisService } from './failure-analysis.service.js';
import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  controllers: [ReportsController],
  providers: [FailureAnalysisService, ReportsService],
})
export class ReportsModule {}
