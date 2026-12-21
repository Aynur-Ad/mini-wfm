import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { CommentBodyDto, CommentQueryDto } from './comment.dto.js';
@ApiTags('WorkOrderComments')
@ApiBearerAuth('access-token')
@ApiNotFoundResponse({ description: 'İş emri veya yorum bulunamadı' })
@ApiForbiddenResponse({ description: 'Bu işlem için yetkiniz yok' })
@ApiConflictResponse({
  description:
    'Yorumlar yalnızca ilk 15 dakika içinde düzenlenebilir veya silinebilir',
})
@Controller('work-orders/:id/comments')
export class CommentsController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly client: WorkforceClient,
  ) {}
  @Get()
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({ summary: 'Yorumları eskiden yeniye sayfalı listeler' })
  list(
    @Param('id', ParseIntPipe) workOrderId: number,
    @Query() q: CommentQueryDto,
  ) {
    return this.client.send('listWorkOrderComments', {
      workOrderId,
      page: q.page,
      limit: q.limit,
    });
  }
  @Post()
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({ summary: 'Yorum ekler' })
  create(
    @Param('id', ParseIntPipe) workOrderId: number,
    @Body() d: CommentBodyDto,
  ) {
    return this.client.send('createWorkOrderComment', {
      workOrderId,
      body: d.body,
    });
  }
  @Patch(':commentId')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({ summary: 'Kendi yorumunu ilk 15 dakika içinde düzenler' })
  update(
    @Param('id', ParseIntPipe) workOrderId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() d: CommentBodyDto,
  ) {
    return this.client.send('updateWorkOrderComment', {
      workOrderId,
      commentId,
      body: d.body,
    });
  }
  @Delete(':commentId')
  @HttpCode(204)
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({ summary: 'Yorumu siler; admin için süre sınırı yoktur' })
  remove(
    @Param('id', ParseIntPipe) workOrderId: number,
    @Param('commentId', ParseIntPipe) commentId: number,
  ) {
    return this.client.send('deleteWorkOrderComment', {
      workOrderId,
      commentId,
    });
  }
}
