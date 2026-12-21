import { normalizeAttachmentName } from './attachment-name.js';
import { Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { WorkOrder } from './entities/work-order.entity.js';
import { WorkOrderAttachment } from './entities/work-order-attachment.entity.js';
import { AttachmentStorage } from './attachment-storage.js';
import { requestContext } from '../common/logging/request-context.js';
const view = (a: WorkOrderAttachment) => ({
  id: a.id,
  workOrderId: a.workOrderId,
  uploadedById: a.uploadedById,
  originalName: normalizeAttachmentName(a.originalName),
  mimeType: a.mimeType,
  sizeBytes: a.sizeBytes,
  createdAt: a.createdAt,
});
@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);
  constructor(
    private readonly source: DataSource,
    private readonly storage: AttachmentStorage,
  ) {}
  private actor() {
    const actor = requestContext.getStore()?.actor;
    if (!actor || actor.role === 'VIEWER')
      throw new RpcException({
        statusCode: 403,
        message: 'Bu işlem için yetkiniz yok',
      });
    return actor;
  }
  async list(workOrderId: number) {
    if (
      !(await this.source
        .getRepository(WorkOrder)
        .existsBy({ id: workOrderId }))
    )
      throw new RpcException({
        statusCode: 404,
        message: 'İş emri bulunamadı',
      });
    return (
      await this.source.getRepository(WorkOrderAttachment).find({
        where: { workOrderId },
        order: { createdAt: 'ASC', id: 'ASC' },
      })
    ).map(view);
  }
  async create(d: {
    workOrderId: number;
    originalName: string;
    mimeType: string;
    content: string;
  }) {
    const actor = this.actor();
    const supported = ['image/jpeg', 'image/png', 'application/pdf'];
    if (
      typeof d.content !== 'string' ||
      d.content.length > Math.ceil(5242880 / 3) * 4
    )
      throw new RpcException({
        statusCode: 400,
        message: 'Dosya en fazla 5 MB olabilir',
      });
    if (
      !supported.includes(d.mimeType) ||
      !d.content ||
      d.content.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(d.content)
    )
      throw new RpcException({
        statusCode: 400,
        message: 'Geçersiz dosya verisi',
      });
    const bytes = Buffer.from(d.content, 'base64');
    if (!bytes.length || bytes.length > 5242880)
      throw new RpcException({
        statusCode: 400,
        message: 'Dosya en fazla 5 MB olabilir',
      });
    const storedName = randomUUID();
    const originalName =
      Array.from(
        normalizeAttachmentName(String(d.originalName ?? 'dosya')),
      )
        .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
        .slice(0, 255)
        .join('') || 'dosya';
    let written = false;
    try {
      const saved = await this.source.transaction(async (manager) => {
        // İş emri satırı kilidi aynı iş emrine paralel yüklemelerin 10 dosya sınırını aşmasını önler.
        const order = await manager.getRepository(WorkOrder).findOne({
          where: { id: d.workOrderId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!order)
          throw new RpcException({
            statusCode: 404,
            message: 'İş emri bulunamadı',
          });
        const repo = manager.getRepository(WorkOrderAttachment);
        if ((await repo.countBy({ workOrderId: d.workOrderId })) >= 10)
          throw new RpcException({
            statusCode: 409,
            message: 'Bir iş emrine en fazla 10 dosya eklenebilir',
          });
        await this.storage.write(storedName, bytes);
        written = true;
        return repo.save(
          repo.create({
            workOrderId: d.workOrderId,
            uploadedById: actor.id,
            originalName,
            storedName,
            mimeType: d.mimeType,
            sizeBytes: bytes.length,
          }),
        );
      });
      return view(saved);
    } catch (error) {
      if (written) {
        try {
          await this.storage.remove(storedName);
        } catch {
          this.logger.error('Başarısız ek kaydının dosyası temizlenemedi');
        }
      }
      throw error;
    }
  }
  async download(workOrderId: number, id: number) {
    const item = await this.source
      .getRepository(WorkOrderAttachment)
      .findOneBy({ id, workOrderId });
    if (!item)
      throw new RpcException({ statusCode: 404, message: 'Ek bulunamadı' });
    let bytes: Buffer;
    try {
      bytes = await this.storage.read(item.storedName);
    } catch {
      this.logger.error(
        JSON.stringify({ attachmentId: id, message: 'Ek dosyası okunamadı' }),
      );
      throw new RpcException({
        statusCode: 404,
        message: 'Ek dosyası bulunamadı',
      });
    }
    return {
      originalName: normalizeAttachmentName(item.originalName),
      mimeType: item.mimeType,
      content: bytes.toString('base64'),
    };
  }
  async remove(workOrderId: number, id: number) {
    const actor = this.actor();
    const item = await this.source.transaction(async (manager) => {
      const repo = manager.getRepository(WorkOrderAttachment);
      const row = await repo.findOne({
        where: { id, workOrderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row)
        throw new RpcException({ statusCode: 404, message: 'Ek bulunamadı' });
      if (row.uploadedById !== actor.id && actor.role !== 'ADMIN')
        throw new RpcException({
          statusCode: 403,
          message: 'Yalnızca yüklediğiniz ekleri silebilirsiniz',
        });
      await repo.delete({ id, workOrderId });
      return row;
    });
    try {
      await this.storage.remove(item.storedName);
    } catch {
      this.logger.error(
        JSON.stringify({
          attachmentId: id,
          sizeBytes: item.sizeBytes,
          mimeType: item.mimeType,
          message: 'Silinen ekin dosyası temizlenemedi',
        }),
      );
    }
    return null;
  }
}
