import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { firstValueFrom } from 'rxjs';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import { normalizeAttachmentName } from './attachment-name.js';
import { AttachmentSizeFilter } from './attachment-size.filter.js';
import {
  downloadDisposition,
  MAX_ATTACHMENT_BYTES,
  validateAttachment,
} from './attachment-file.js';
interface Upload {
  buffer: Buffer;
  originalname: string;
  size: number;
}
@ApiTags('WorkOrderAttachments')
@ApiBearerAuth('access-token')
@ApiBadRequestResponse({
  description: 'Dosya en fazla 5 MB olabilir / Desteklenmeyen dosya türü',
})
@ApiConflictResponse({
  description: 'Bir iş emrine en fazla 10 dosya eklenebilir',
})
@ApiNotFoundResponse({ description: 'İş emri veya ek bulunamadı' })
@ApiForbiddenResponse({ description: 'Bu işlem için yetkiniz yok' })
@Controller('work-orders/:id/attachments')
export class AttachmentsController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly client: WorkforceClient,
  ) {}
  @Get()
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({ summary: 'İş emrinin eklerini listeler' })
  list(@Param('id', ParseIntPipe) workOrderId: number) {
    return this.client.send('listWorkOrderAttachments', { workOrderId });
  }
  @Post()
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @UseFilters(AttachmentSizeFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1, fields: 0 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary:
      'JPEG, PNG veya PDF ekler; dosya başına 5 MB, iş emri başına 10 dosya',
  })
  upload(
    @Param('id', ParseIntPipe) workOrderId: number,
    @UploadedFile() file: Upload | undefined,
  ) {
    if (!file) throw new BadRequestException('Dosya seçilmelidir');
    const mimeType = validateAttachment(file.buffer);
    return this.client.send('createWorkOrderAttachment', {
      workOrderId,
      originalName: normalizeAttachmentName(file.originalname),
      mimeType,
      content: file.buffer.toString('base64'),
    });
  }
  @Get(':attachmentId/download')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({ summary: 'Eki token ile indirir' })
  async download(
    @Param('id', ParseIntPipe) workOrderId: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
  ) {
    const file = await firstValueFrom(
      this.client.send<{
        content: string;
        mimeType: string;
        originalName: string;
      }>('downloadWorkOrderAttachment', { workOrderId, attachmentId }),
    );
    const bytes = Buffer.from(file.content, 'base64');
    return new StreamableFile(bytes, {
      type: file.mimeType,
      disposition: downloadDisposition(file.originalName),
      length: bytes.length,
    });
  }
  @Delete(':attachmentId')
  @HttpCode(204)
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({ summary: 'Yükleyen kişi veya admin eki siler' })
  remove(
    @Param('id', ParseIntPipe) workOrderId: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
  ) {
    return this.client.send('deleteWorkOrderAttachment', {
      workOrderId,
      attachmentId,
    });
  }
}
