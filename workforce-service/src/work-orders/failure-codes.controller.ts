import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import type { CatalogPageQuery } from './failure-catalog.service.js';
import { FailureCatalogService } from './failure-catalog.service.js';
import type { FaultCodeField } from './fault-codes.js';
import type { CatalogAction } from './catalog-model.js';
@Controller()
export class FailureCodesController {
  constructor(private readonly catalog: FailureCatalogService) {}
  @MessagePattern('listWorkOrderCodes') find(
    @Payload()
    query: {
      field: FaultCodeField;
      parentId?: string;
      options?: CatalogPageQuery;
    },
  ) {
    return this.catalog.children(query.field, query.parentId, query.options);
  }
  @MessagePattern('findActiveCodeByMappingCode') byMappingCode(
    @Payload() query: { mappingCode: string; field?: FaultCodeField },
  ) {
    return this.catalog.findActiveByMappingCode(query.mappingCode, query.field);
  }
  @MessagePattern('updateWorkOrderCode') update(
    @Payload()
    query: {
      field: FaultCodeField;
      id: string;
      patch: Parameters<FailureCatalogService['update']>[2];
      expectedRevision: number;
    },
  ) {
    return this.catalog.update(
      query.field,
      query.id,
      query.patch,
      query.expectedRevision,
    );
  }
  @MessagePattern('getCatalogFilterMetadata') metadata() {
    return this.catalog.metadata();
  }
  @MessagePattern('lookupWorkOrderCodes') lookup(
    @Payload() query: { ids: string[] },
  ) {
    return this.catalog.lookup(query.ids);
  }
  @MessagePattern('exportCatalogFilter') snapshot() {
    return this.catalog.snapshot();
  }
  @MessagePattern('mutateCatalogFilter') mutate(
    @Payload() query: { action: CatalogAction; expectedRevision: number },
  ) {
    return this.catalog.mutate(query.action, query.expectedRevision);
  }
}
