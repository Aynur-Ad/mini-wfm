import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { FailureCatalogService } from './failure-catalog.service.js';
import type { FaultCodeField } from './fault-codes.js';
import type { CatalogAction } from './catalog-model.js';
@Controller()
export class FailureCodesController {
  constructor(private readonly catalog: FailureCatalogService) {}
  @MessagePattern('findFailureCodes') find(
    @Payload() query: { field: FaultCodeField; parentId?: string },
  ) {
    return this.catalog.children(query.field, query.parentId);
  }
  @MessagePattern('findFailureCatalog') snapshot() {
    return this.catalog.snapshot();
  }
  @MessagePattern('mutateFailureCatalog') mutate(
    @Payload() query: { action: CatalogAction; expectedRevision: number },
  ) {
    return this.catalog.mutate(query.action, query.expectedRevision);
  }
}
