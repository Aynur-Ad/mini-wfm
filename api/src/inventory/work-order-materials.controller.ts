import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  ParseIntPipe,
  Inject,
  HttpCode,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  Min,
  IsNumber,
  IsArray,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole as R } from '../accounts/account-role.js';
export class OrderMaterialDto {
  @ApiProperty() @IsInt() @Min(1) materialId: number;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) quantity: number;
}
export class OrderMaterialsDto {
  @ApiProperty({ minimum: 1, description: 'Plan açıldığında okunan sürüm' })
  @IsInt()
  @Min(1)
  version: number;

  @ApiProperty({ type: [OrderMaterialDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => OrderMaterialDto)
  items: OrderMaterialDto[];
}
@ApiTags('Order materials')
@ApiBearerAuth('access-token')
@Controller('work-orders/:id/materials')
export class WorkOrderMaterialsController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly c: WorkforceClient,
  ) {}
  @Get() @Roles(R.ADMIN, R.PLANNER, R.VIEWER) list(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.c.send('listOrderMaterials', id);
  }
  @Get('plan') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) plan(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.c.send('getOrderMaterialPlan', id);
  }
  @Put() @Roles(R.ADMIN, R.PLANNER) save(
    @Param('id', ParseIntPipe) id: number,
    @Body() p: OrderMaterialsDto,
  ) {
    return this.c.send('saveOrderMaterials', { id, items: p.items, version: p.version });
  }
  @Post('consume') @HttpCode(200) @Roles(R.ADMIN, R.PLANNER) consume(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: OrderMaterialDto,
  ) {
    return this.c.send('consumeOrderMaterials', { id, data });
  }
}
