import { Public } from './common/decorators/public.decorator.js';
import { WorkforceClient } from './common/clients/workforce-client.js';
import { Roles } from './common/decorators/roles.decorator.js';
import { AccountRole } from './accounts/account-role.js';
import { AuditQueryDto } from './audit/audit-query.dto.js';
import {
  Controller,
  Get,
  Inject,
  Optional,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiBearerAuth,
} from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import { AppService } from './app.service.js';

export interface HealthResponse {
  status: 'ok';
  workforce: 'up';
  redis: 'up' | 'down';
}

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional()
    @Inject('WORKFORCE_SERVICE')
    private readonly workforce?: WorkforceClient,
  ) {}
  @Get('audit-logs')
  @Roles(AccountRole.ADMIN)
  @ApiTags('Audit')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Yönetici için kalıcı denetim kayıtları' })
  audit(@Query() q: AuditQueryDto) {
    if (!this.workforce)
      throw new ServiceUnavailableException(
        'Denetim kaydı servisine erişilemiyor',
      );
    return this.workforce.send('listAuditLogs', q);
  }

  @Public()
  @Get('health')
  @ApiOperation({
    summary: 'Workforce ve Redis bağlantı durumunu gösterir',
    description: 'Herkese açık; token gerekmez.',
  })
  @ApiResponse({
    status: 200,
    description: 'Redis down olsa da uygulama çalışır ve HTTP 200 döner.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['ok'] },
        workforce: { type: 'string', enum: ['up'] },
        redis: { type: 'string', enum: ['up', 'down'] },
      },
    },
  })
  getHealth(): Observable<HealthResponse> {
    return this.appService.getHealth();
  }
}
