import { stageNotifications } from '../common/outbox/notification-outbox.js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import {
  requestContext,
  resolveCorrelationId,
} from '../common/logging/request-context.js';
import { WorkOrder } from './entities/work-order.entity.js';
import { WorkOrderComment } from './entities/work-order-comment.entity.js';
import { WorkOrderEventsPublisher } from './events/work-order-events.publisher.js';
import { assertCommentAccess, commentBody } from './comment-policy.js';
function view(c: WorkOrderComment) {
  return {
    id: c.id,
    workOrderId: c.workOrderId,
    authorId: c.authorId,
    authorName: c.author.username,
    body: c.body,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    edited: c.updatedAt.getTime() > c.createdAt.getTime(),
  };
}
@Injectable()
export class CommentsService {
  constructor(
    private readonly source: DataSource,
    private readonly events: WorkOrderEventsPublisher,
  ) {}
  async list(workOrderId: number, page = 1, limit = 20) {
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 2147483647 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      throw new RpcException({
        statusCode: 400,
        message: 'Geçersiz sayfa veya limit',
      });
    if (
      !(await this.source
        .getRepository(WorkOrder)
        .existsBy({ id: workOrderId }))
    )
      throw new RpcException({
        statusCode: 404,
        message: 'İş emri bulunamadı',
      });
    const [rows, total] = await this.source
      .getRepository(WorkOrderComment)
      .findAndCount({
        where: { workOrderId },
        relations: { author: true },
        order: { createdAt: 'ASC', id: 'ASC' },
        skip: (page - 1) * limit,
        take: limit,
      });
    return { data: rows.map(view), total, page, limit };
  }
  async create(workOrderId: number, input: unknown) {
    const actor = requestContext.getStore()?.actor;
    if (!actor || actor.role === 'VIEWER')
      throw new RpcException({
        statusCode: 403,
        message: 'Bu işlem için yetkiniz yok',
      });
    const body = commentBody(input);
    const result = await this.source.transaction(async (manager) => {
      const order = await manager.getRepository(WorkOrder).findOne({
        where: { id: workOrderId },
        lock: { mode: 'pessimistic_read' },
      });
      if (!order)
        throw new RpcException({
          statusCode: 404,
          message: 'İş emri bulunamadı',
        });
      const now = new Date();
      const repository = manager.getRepository(WorkOrderComment);
      const comment = await repository.save(
        repository.create({
          workOrderId,
          authorId: actor.id,
          body,
          createdAt: now,
          updatedAt: now,
        }),
      );
      const result = {
        order,
        comment: await repository.findOneOrFail({
          where: { id: comment.id },
          relations: { author: true },
        }),
      };
      const event = {
        eventId: randomUUID(),
        correlationId: resolveCorrelationId(
          requestContext.getStore()?.correlationId,
        ),
        workOrderId,
        workOrderCode: result.order.code,
        teamId: result.order.teamId,
        occurredAt: result.comment.createdAt.toISOString(),
        fromStatus: result.order.status,
        toStatus: result.order.status,
        workforceUserIds: [],
        recipientAccountIds:
          result.order.createdById === actor.id
            ? []
            : [result.order.createdById],
        authorAccountId: actor.id,
        commentId: result.comment.id,
      };
      await stageNotifications(manager, [
        { topic: 'workOrderCommented', payload: event },
      ]);
      return { ...result, event };
    });
    await this.events.publish('workOrderCommented', result.event);
    return view(result.comment);
  }
  async change(
    workOrderId: number,
    commentId: number,
    action: 'update' | 'delete',
    input?: unknown,
  ) {
    return this.source.transaction(async (manager) => {
      const repo = manager.getRepository(WorkOrderComment);
      const comment = await repo.findOne({
        where: { id: commentId, workOrderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!comment)
        throw new RpcException({
          statusCode: 404,
          message: 'Yorum bulunamadı',
        });
      assertCommentAccess(requestContext.getStore()?.actor, comment, action);
      if (action === 'delete') {
        await repo.remove(comment);
        return null;
      }
      comment.body = commentBody(input);
      comment.updatedAt = new Date(
        Math.max(Date.now(), comment.createdAt.getTime() + 1),
      );
      await repo.save(comment);
      return view(
        await repo.findOneOrFail({
          where: { id: commentId },
          relations: { author: true },
        }),
      );
    });
  }
}
