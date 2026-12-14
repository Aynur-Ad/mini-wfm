import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AttachmentsService } from './attachments.service.js';
@Controller()
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}
  @MessagePattern('listWorkOrderAttachments') list(
    @Payload() d: { workOrderId: number },
  ) {
    return this.attachments.list(d.workOrderId);
  }
  @MessagePattern('createWorkOrderAttachment') create(
    @Payload()
    d: {
      workOrderId: number;
      originalName: string;
      mimeType: string;
      content: string;
    },
  ) {
    return this.attachments.create(d);
  }
  @MessagePattern('downloadWorkOrderAttachment') download(
    @Payload() d: { workOrderId: number; attachmentId: number },
  ) {
    return this.attachments.download(d.workOrderId, d.attachmentId);
  }
  @MessagePattern('deleteWorkOrderAttachment') remove(
    @Payload() d: { workOrderId: number; attachmentId: number },
  ) {
    return this.attachments.remove(d.workOrderId, d.attachmentId);
  }
}
