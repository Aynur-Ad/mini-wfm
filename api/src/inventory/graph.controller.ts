import {
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Query,
  HttpException,
  ServiceUnavailableException,
  OnModuleDestroy,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiPropertyOptional } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { ClientProxyFactory, Transport } from '@nestjs/microservices';
import type { ClientProxy } from '@nestjs/microservices';
import { firstValueFrom, timeout } from 'rxjs';
import { Type } from 'class-transformer';
import { IsNumber, Min, Max, IsOptional } from 'class-validator';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole as R } from '../accounts/account-role.js';
export class BomQueryDto {
  @ApiPropertyOptional({
    type: 'number',
    default: 1,
    minimum: 0.01,
    maximum: 1000000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1000000)
  quantity: number = 1;
}
@ApiTags('Material graph')
@ApiBearerAuth('access-token')
@Controller()
export class MaterialGraphController implements OnModuleDestroy {
  private client?: ClientProxy;
  constructor(
    private readonly config: ConfigService,
    @Inject('WORKFORCE_SERVICE') private readonly workforce: WorkforceClient,
  ) {}
  private async send(pattern: string, data: unknown) {
    try {
      this.client ??= ClientProxyFactory.create({
        transport: Transport.TCP,
        options: {
          host:
            this.config.get<string>('GRAPH_HOST') ??
            process.env.GRAPH_HOST ??
            'localhost',
          port: Number(
            this.config.get('GRAPH_PORT') ?? process.env.GRAPH_PORT ?? 4003,
          ),
        },
      });
      return await firstValueFrom(
        this.client.send(pattern, data).pipe(timeout(10000)),
      );
    } catch (e) {
      const err = e as { statusCode?: number; message?: string };
      if ([400, 404, 409].includes(err.statusCode ?? 0))
        throw new HttpException(
          err.message ?? 'Geçersiz graf isteği',
          err.statusCode!,
        );
      throw new ServiceUnavailableException(
        'Malzeme ağına şu anda erişilemiyor',
      );
    }
  }
  @Get('materials/:id/bom') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) bom(
    @Param('id', ParseIntPipe) id: number,
    @Query() q: BomQueryDto,
  ) {
    return this.send('materialBom', { id, quantity: q.quantity });
  }
  @Get('materials/:id/impact') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) impact(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.send('materialImpact', id);
  }
  @Get('work-orders/:id/material-sources')
  @Roles(R.ADMIN, R.PLANNER, R.VIEWER)
  async sources(@Param('id', ParseIntPipe) id: number) {
    const order = await firstValueFrom(
      this.workforce
        .send<{ teamId: number | null }>('findOneWorkOrder', id)
        .pipe(timeout(10000)),
    );
    return this.send('materialSources', { id, teamId: order.teamId });
  }
  onModuleDestroy() {
    this.client?.close();
  }
}
