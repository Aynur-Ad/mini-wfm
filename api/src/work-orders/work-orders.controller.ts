import { TeamSuggestionsDto } from './dto/team-suggestions.dto.js';
import {
  QueryWorkOrderMapDto,
  QueryNearbyWorkOrdersDto,
} from './dto/query-work-order-map.dto.js';
import {
  WorkOrderMapDto,
  NearbyWorkOrdersDto,
} from './dto/work-order-map.dto.js';
import { QueryWorkOrdersDto } from './dto/query-work-orders.dto.js';
import { WorkOrderListDto } from './dto/work-order-list.dto.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../auth/auth-user.js';
import { ChangeWorkOrderStatusDto } from './dto/change-work-order-status.dto.js';
import { WorkOrderHistoryDto } from './dto/work-order-history.dto.js';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccountRole } from '../accounts/account-role.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { WorkOrdersService } from './work-orders.service.js';
import { CreateWorkOrderDto } from './dto/create-work-order.dto.js';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto.js';
import { WorkOrderResponseDto } from './dto/work-order-response.dto.js';
@ApiTags('WorkOrders')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({
  description: 'Token yok, geçersiz veya süresi dolmuş',
})
@ApiForbiddenResponse({ description: 'Bu işlem için yetkiniz yok' })
@ApiBadRequestResponse({ description: 'Geçersiz veri veya geçmiş son tarih' })
@ApiNotFoundResponse({ description: 'İş emri bulunamadı' })
@Controller('work-orders')
export class WorkOrdersController {
  constructor(private readonly orders: WorkOrdersService) {}
  @Post()
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({
    summary: 'İş emri oluşturur',
    description:
      'İzin verilen roller: ADMIN, PLANNER. Kod sequence ile, oluşturan actor ile belirlenir. Durum OPEN, ekip null; öncelik varsayılan MEDIUM.',
  })
  @ApiCreatedResponse({ type: WorkOrderResponseDto })
  create(@Body() dto: CreateWorkOrderDto) {
    return this.orders.create(dto);
  }
  @Get()
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'İş emirlerini filtreler ve sayfalı listeler',
    description:
      'İzin verilen roller: ADMIN, PLANNER, VIEWER. Filtreler AND ile birleşir; çoklu status kendi içinde OR. Öncelik desc: URGENT, HIGH, MEDIUM, LOW. overdue=false ek filtre uygulamaz.',
  })
  @ApiOkResponse({ type: WorkOrderListDto })
  findAll(@Query() dto: QueryWorkOrdersDto) {
    return this.orders.findAll(dto);
  }
  @Get('map')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'Harita alanındaki konumlu iş emirlerini getirir',
    description:
      'İptal edilen iş emirleri filtrelerden bağımsız olarak hariç tutulur. En fazla 2.000 kayıt; fazlasında truncated=true. bbox önce boylam sırasındadır. Filtreler AND, çoklu status kendi içinde OR. overdue=false ek filtre uygulamaz.',
  })
  @ApiOkResponse({ type: WorkOrderMapDto })
  map(@Query() dto: QueryWorkOrderMapDto) {
    return this.orders.map(dto);
  }
  @Get('nearby')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'Bir noktaya yakın kapanmamış iş emirlerini getirir',
    description:
      'OPEN, ASSIGNED ve IN_PROGRESS durumları; mesafeye göre artan sırada en fazla 50 kayıt. radius metre cinsinden, varsayılan 5.000 ve en fazla 50.000.',
  })
  @ApiOkResponse({ type: NearbyWorkOrdersDto })
  nearby(@Query() dto: QueryNearbyWorkOrdersDto) {
    return this.orders.nearby(dto);
  }
  @Get(':id')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'İş emri detayını getirir',
    description: 'İzin verilen roller: ADMIN, PLANNER, VIEWER.',
  })
  @ApiOkResponse({ type: WorkOrderResponseDto })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.orders.findOne(id);
  }
  @Patch(':id')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({
    summary: 'İş emrini kısmi günceller',
    description:
      'İzin verilen roller: ADMIN, PLANNER. version zorunludur. Başlık, açıklama, öncelik, son tarih, arıza kodları, location ve address güncellenebilir; status ve teamId yok sayılır. Kapanmış iş emri güncellenemez.',
  })
  @ApiOkResponse({ type: WorkOrderResponseDto })
  @ApiConflictResponse({ description: 'Eski version veya kapanmış iş emri' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkOrderDto,
  ) {
    return this.orders.update(id, dto);
  }
  @Patch(':id/status')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER)
  @ApiOperation({
    summary: 'İş emrinin durumunu değiştirir',
    description:
      'İzin verilen roller: ADMIN, PLANNER. version zorunludur. IN_PROGRESS → CANCELLED yalnızca ADMIN. ASSIGNED hedefi aktif ve aktif üyeli ekip ister. İptalde reason zorunlu. Geçiş ve geçmiş tek transaction içindedir.',
  })
  @ApiOkResponse({ type: WorkOrderResponseDto })
  @ApiConflictResponse({
    description:
      'Eski version, izinsiz durum geçişi veya atamaya uygun olmayan ekip',
  })
  changeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChangeWorkOrderStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.orders.changeStatus(id, dto, user);
  }

  @Get(':id/team-suggestions')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'Açık iş emri için ilk üç ekip önerisi',
    description:
      'İzin verilen roller: ADMIN, PLANNER, VIEWER. Kapasite şimdi-dueAt arasıdır; puan ve ölçüt dökümü döner.',
  })
  @ApiOkResponse({ type: TeamSuggestionsDto })
  @ApiConflictResponse({ description: 'Yalnız OPEN durumunda öneri yapılır' })
  suggestions(@Param('id', ParseIntPipe) id: number) {
    return this.orders.suggestions(id);
  }
  @Get(':id/history')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'Durum geçmişini getirir',
    description:
      'İzin verilen roller: ADMIN, PLANNER, VIEWER. Eskiden yeniye, değiştiren hesabın kullanıcı adıyla döner.',
  })
  @ApiOkResponse({ type: WorkOrderHistoryDto, isArray: true })
  findHistory(@Param('id', ParseIntPipe) id: number) {
    return this.orders.findHistory(id);
  }
}
