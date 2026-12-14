import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { CommentsService } from './comments.service.js';
@Controller()
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}
  @MessagePattern('listWorkOrderComments') list(
    @Payload() d: { workOrderId: number; page?: number; limit?: number },
  ) {
    return this.comments.list(d.workOrderId, d.page, d.limit);
  }
  @MessagePattern('createWorkOrderComment') create(
    @Payload() d: { workOrderId: number; body: string },
  ) {
    return this.comments.create(d.workOrderId, d.body);
  }
  @MessagePattern('updateWorkOrderComment') update(
    @Payload() d: { workOrderId: number; commentId: number; body: string },
  ) {
    return this.comments.change(d.workOrderId, d.commentId, 'update', d.body);
  }
  @MessagePattern('deleteWorkOrderComment') remove(
    @Payload() d: { workOrderId: number; commentId: number },
  ) {
    return this.comments.change(d.workOrderId, d.commentId, 'delete');
  }
}
