import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { GraphExportService } from './graph-export.service.js';
import { DefinitionsService } from './definitions.service.js';
import type { WarehouseInput, MaterialInput } from './definitions.service.js';
@Controller()
export class InventoryController {
  constructor(
    private readonly d: DefinitionsService,
    private readonly graph: GraphExportService,
  ) {}
  @MessagePattern<string>('exportInventoryGraph') exportGraph() {
    return this.graph.all();
  }
  @MessagePattern<string>('listWarehouses') listW(
    @Payload() q: Parameters<DefinitionsService['list']>[1],
  ) {
    return this.d.list('warehouses', q);
  }
  @MessagePattern<string>('listMaterials') listM(
    @Payload() q: Parameters<DefinitionsService['list']>[1],
  ) {
    return this.d.list('materials', q);
  }
  @MessagePattern<string>('findWarehouse') findW(@Payload() id: number) {
    return this.d.findWarehouse(id);
  }
  @MessagePattern<string>('findMaterial') findM(@Payload() id: number) {
    return this.d.findMaterial(id);
  }
  @MessagePattern<string>('saveWarehouse') saveW(
    @Payload() p: { id?: number; data: WarehouseInput },
  ) {
    return this.d.warehouse(p.data, p.id);
  }
  @MessagePattern<string>('saveMaterial') saveM(
    @Payload() p: { id?: number; data: MaterialInput },
  ) {
    return this.d.saveMaterial(p.data, p.id);
  }
  @MessagePattern<string>('warehouseLinks') links(
    @Payload()
    p: {
      id: number;
      items: Parameters<DefinitionsService['links']>[1];
    },
  ) {
    return this.d.links(p.id, p.items);
  }
  @MessagePattern<string>('materialComponents') components(
    @Payload()
    p: {
      id: number;
      items: Parameters<DefinitionsService['components']>[1];
    },
  ) {
    return this.d.components(p.id, p.items);
  }
  @MessagePattern<string>('materialSubstitutes') subs(
    @Payload() p: { id: number; ids: number[] },
  ) {
    return this.d.substitutes(p.id, p.ids);
  }
  @MessagePattern<string>('deleteInventory') remove(
    @Payload() p: { kind: 'warehouse' | 'material'; id: number },
  ) {
    return this.d.remove(p.kind, p.id);
  }
}
