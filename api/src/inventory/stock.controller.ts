import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  Query,
  Inject,
  HttpCode,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  IsInt,
  Min,
  IsOptional,
  IsNumber,
  IsString,
  MaxLength,
  IsIn,
  Matches,
  IsBoolean,
} from 'class-validator';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole as R } from '../accounts/account-role.js';
import { InventoryQueryDto } from './inventory.dto.js';
export class StockDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) warehouseId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  fromWarehouseId?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) toWarehouseId?: number;
  @ApiProperty() @IsInt() @Min(1) materialId: number;
  @ApiProperty() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) quantity: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
export class StockQueryDto extends InventoryQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  hideZero?: boolean;
}
export class MovementQueryDto extends InventoryQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  warehouseId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['IN', 'OUT', 'TRANSFER', 'CONSUME'])
  type?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}
@ApiTags('Stock')
@ApiBearerAuth('access-token')
@Controller()
export class StockController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly c: WorkforceClient,
  ) {}
  @Get('warehouses/:id/stock') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) stock(
    @Param('id', ParseIntPipe) id: number,
    @Query() q: StockQueryDto,
  ) {
    return this.c.send('warehouseStock', { id, q });
  }
  @Get('stock/movements') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) movements(
    @Query() q: MovementQueryDto,
  ) {
    return this.c.send('stockMovements', q);
  }
  @Post('stock/in') @HttpCode(200) @Roles(R.ADMIN, R.PLANNER) in(
    @Body() data: StockDto,
  ) {
    return this.c.send('stockMove', { type: 'IN', data });
  }
  @Post('stock/out') @HttpCode(200) @Roles(R.ADMIN, R.PLANNER) out(
    @Body() data: StockDto,
  ) {
    return this.c.send('stockMove', { type: 'OUT', data });
  }
  @Post('stock/transfer') @HttpCode(200) @Roles(R.ADMIN, R.PLANNER) transfer(
    @Body() data: StockDto,
  ) {
    return this.c.send('stockMove', { type: 'TRANSFER', data });
  }
}
