import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  ParseIntPipe,
  Query,
  Inject,
  HttpCode,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiPropertyOptional,
  ApiNotFoundResponse,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsOptional, IsBoolean, IsInt, Min, Max } from 'class-validator';
import { ClientProxy } from '@nestjs/microservices';
import { timeout } from 'rxjs';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/auth-user.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import {
  requestContext,
  resolveCorrelationId,
} from '../common/logging/request-context.js';
export class MyNotificationsQuery {
  @ApiPropertyOptional({
    type: 'integer',
    default: 1,
    minimum: 1,
    maximum: 2147483647,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  page: number = 1;
  @ApiPropertyOptional({ type: 'boolean', default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  unreadOnly: boolean = false;
}
@ApiTags('My notifications')
@ApiBearerAuth('access-token')
@Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
@Controller('me/notifications')
export class MyNotificationsController {
  constructor(
    @Inject('NOTIFICATION_TCP') private readonly client: ClientProxy,
  ) {}
  private send(pattern: string, user: AuthUser, data: unknown = {}) {
    return this.client
      .send(pattern, {
        actor: user,
        correlationId: resolveCorrelationId(
          requestContext.getStore()?.correlationId,
        ),
        data,
      })
      .pipe(timeout(3000));
  }
  @Get()
  @ApiOperation({
    summary:
      'Yalnız oturumdaki hesabın bildirimlerini listeler; sayfa başına 10 kayıt',
  })
  list(@CurrentUser() user: AuthUser, @Query() query: MyNotificationsQuery) {
    return this.send('myNotifications', user, {
      page: query.page,
      unreadOnly: query.unreadOnly,
    });
  }
  @Get('unread-count')
  @ApiOperation({ summary: 'Hesabın okunmamış bildirim sayısı' })
  count(@CurrentUser() user: AuthUser) {
    return this.send('myNotificationCount', user);
  }
  @Patch(':id/read')
  @ApiNotFoundResponse({ description: 'Bildirim yok veya başka hesaba ait' })
  @ApiOperation({
    summary: 'Bildirimi okundu işaretler; ilk okuma zamanı korunur',
  })
  read(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.send('readMyNotification', user, { id });
  }
  @Post('read-all')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hesabın tüm bildirimlerini okundu işaretler' })
  readAll(@CurrentUser() user: AuthUser) {
    return this.send('readAllMyNotifications', user);
  }
}
