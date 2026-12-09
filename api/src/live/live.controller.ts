import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import {
  LiveLocationDto,
  LiveLocationsQueryDto,
  LocationUpdatedDto,
  NearbyStaffDto,
  NearbyStaffQueryDto,
  RecordLocationDto,
} from './live.dto.js';
@ApiTags('Live staff')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Oturum gerekli' })
@ApiForbiddenResponse({ description: 'Yetkiniz yok' })
@ApiBadRequestResponse({
  description: 'Geçersiz ID, koordinat, tarih veya yarıçap',
})
@Controller()
export class LiveController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly client: WorkforceClient,
  ) {}
  @Post('workforce-users/:id/location')
  @Roles(AccountRole.ADMIN)
  @HttpCode(200)
  @ApiOperation({
    summary: 'Personelin son konumunu kaydet (ADMIN)',
    description:
      'Eski veya aynı tarihli konum güncellenmez: updated=false. Konum geçmişi tutulmaz.',
  })
  @ApiOkResponse({ type: LocationUpdatedDto })
  @ApiNotFoundResponse({ description: 'Personel bulunamadı' })
  @ApiConflictResponse({ description: 'Personel pasif' })
  record(
    @Param('id', ParseIntPipe) userId: number,
    @Body() dto: RecordLocationDto,
  ) {
    return this.client.send<LocationUpdatedDto>('recordStaffLocation', {
      lat: dto.lat,
      lng: dto.lng,
      recordedAt: dto.recordedAt,
      userId,
    });
  }
  @Get('live/locations')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary:
      'Son 5 dakikada konum gönderen aktif personeli listele (tüm roller)',
  })
  @ApiOkResponse({ type: LiveLocationDto, isArray: true })
  locations(@Query() dto: LiveLocationsQueryDto) {
    return this.client.send<LiveLocationDto[]>('listLiveLocations', dto);
  }
  @Get('work-orders/:id/nearby-staff')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary:
      'İş emrine yakın çevrimiçi personeli mesafeye göre listele (tüm roller)',
  })
  @ApiOkResponse({ type: NearbyStaffDto, isArray: true })
  @ApiNotFoundResponse({ description: 'İş emri bulunamadı' })
  @ApiConflictResponse({ description: 'İş emrinin konumu yok' })
  nearby(
    @Param('id', ParseIntPipe) orderId: number,
    @Query() dto: NearbyStaffQueryDto,
  ) {
    return this.client.send<NearbyStaffDto[]>('nearbyStaff', {
      orderId,
      radius: dto.radius,
    });
  }
}
