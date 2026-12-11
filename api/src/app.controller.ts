import { Public } from './common/decorators/public.decorator.js';
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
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
  constructor(private readonly appService: AppService) {}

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
