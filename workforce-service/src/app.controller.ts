import { listAuditLogs } from './common/audit/audit-query.js';
import type { AuditQuery } from './common/audit/audit-query.js';
import { DataSource } from 'typeorm';
import { Controller, Optional } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';

@Controller()
export class AppController {
  constructor(@Optional() private readonly source?: DataSource) {}
  @MessagePattern<string>('listAuditLogs') audit(@Payload() query: AuditQuery) {
    if (!this.source)
      throw new RpcException({
        statusCode: 503,
        message: 'Denetim kaydı servisine erişilemiyor',
      });
    return listAuditLogs(this.source, query);
  }
  @MessagePattern('ping')
  ping(): string {
    return 'pong';
  }
}
