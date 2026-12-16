import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  Query,
  Inject,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole as R } from '../accounts/account-role.js';
import {
  InventoryQueryDto,
  WarehouseDto,
  MaterialDto,
  LinksDto,
  ComponentsDto,
  SubstitutesDto,
} from './inventory.dto.js';
@ApiTags('Inventory')
@ApiBearerAuth('access-token')
@Controller()
export class DefinitionsController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly client: WorkforceClient,
  ) {}
  @Get('warehouses') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) warehouses(
    @Query() q: InventoryQueryDto,
  ) {
    return this.client.send('listWarehouses', q);
  }
  @Get('warehouses/:id') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) warehouse(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('findWarehouse', id);
  }
  @Post('warehouses') @Roles(R.ADMIN) createWarehouse(
    @Body() data: WarehouseDto,
  ) {
    return this.client.send('saveWarehouse', { data });
  }
  @Put('warehouses/:id') @Roles(R.ADMIN) updateWarehouse(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: WarehouseDto,
  ) {
    return this.client.send('saveWarehouse', { id, data });
  }
  @Delete('warehouses/:id') @Roles(R.ADMIN) deleteWarehouse(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('deleteInventory', { kind: 'warehouse', id });
  }
  @Get('warehouses/:id/links') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) links(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('findWarehouse', id);
  }
  @Put('warehouses/:id/links') @Roles(R.ADMIN) saveLinks(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: LinksDto,
  ) {
    return this.client.send('warehouseLinks', { id, items: data.items });
  }
  @Get('materials') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) materials(
    @Query() q: InventoryQueryDto,
  ) {
    return this.client.send('listMaterials', q);
  }
  @Get('materials/:id') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) material(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('findMaterial', id);
  }
  @Post('materials') @Roles(R.ADMIN) createMaterial(@Body() data: MaterialDto) {
    return this.client.send('saveMaterial', { data });
  }
  @Put('materials/:id') @Roles(R.ADMIN) updateMaterial(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: MaterialDto,
  ) {
    return this.client.send('saveMaterial', { id, data });
  }
  @Delete('materials/:id') @Roles(R.ADMIN) deleteMaterial(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('deleteInventory', { kind: 'material', id });
  }
  @Put('materials/:id/components') @Roles(R.ADMIN) components(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: ComponentsDto,
  ) {
    return this.client.send('materialComponents', { id, items: data.items });
  }
  @Put('materials/:id/substitutes') @Roles(R.ADMIN) substitutes(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: SubstitutesDto,
  ) {
    return this.client.send('materialSubstitutes', { id, ids: data.ids });
  }
}
