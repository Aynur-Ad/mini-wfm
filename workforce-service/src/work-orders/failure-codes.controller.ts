import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { findFailureCodes, type FaultCodeField } from './fault-codes.js';
@Controller()
export class FailureCodesController {
  @MessagePattern('findFailureCodes') find(
    @Payload() query: { field: FaultCodeField; parentId?: string },
  ) {
    try {
      return findFailureCodes(query.field, query.parentId);
    } catch {
      throw new RpcException({
        statusCode: 400,
        message: 'Geçersiz kod alanı veya üst kod',
      });
    }
  }
}
