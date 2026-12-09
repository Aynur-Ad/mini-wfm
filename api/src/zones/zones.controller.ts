import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { map } from 'rxjs';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { PutTeamZoneDto } from './dto/put-team-zone.dto.js';
import { TeamZoneResponseDto } from './dto/team-zone-response.dto.js';
const readers = [AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER];
@ApiTags('Zones')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ description: 'Oturum gerekli' })
@ApiForbiddenResponse({ description: 'Bu işlem için yetkiniz yok' })
@Controller()
export class ZonesController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly client: WorkforceClient,
  ) {}
  @Get('zones')
  @Roles(...readers)
  @ApiOperation({
    summary: 'Ekip bölgelerini GeoJSON Polygon olarak listeler',
    description: 'İzin verilen roller: ADMIN, PLANNER, VIEWER.',
  })
  @ApiOkResponse({ type: TeamZoneResponseDto, isArray: true })
  list() {
    return this.client.send<TeamZoneResponseDto[]>('listTeamZones', {});
  }
  @Get('teams/:id/zone')
  @Roles(...readers)
  @ApiOperation({
    summary: 'Ekibin bölgesini getirir; bölgesi yoksa null döner',
    description: 'İzin verilen roller: ADMIN, PLANNER, VIEWER.',
  })
  @ApiOkResponse({ type: TeamZoneResponseDto, description: 'Bölge veya null' })
  @ApiNotFoundResponse({ description: 'Ekip bulunamadı' })
  get(@Param('id', ParseIntPipe) teamId: number) {
    return this.client.send<TeamZoneResponseDto | null>('getTeamZone', teamId);
  }
  @Put('teams/:id/zone')
  @Roles(AccountRole.ADMIN)
  @ApiOperation({
    summary: 'Ekibin bölgesini oluşturur veya günceller',
    description:
      'İzin verilen roller: ADMIN. Koordinatlar [lng,lat]; toplam 4–500 nokta, halkalar kapalı ve Türkiye kutusu içinde olmalı. Kenardan temas kabul edilir.',
  })
  @ApiOkResponse({ type: TeamZoneResponseDto })
  @ApiBadRequestResponse({
    description:
      'Geçersiz GeoJSON, koordinat, nokta sayısı veya kendini kesen poligon',
  })
  @ApiConflictResponse({
    description: 'Bölge, X ekibinin bölgesiyle çakışıyor',
  })
  @ApiNotFoundResponse({ description: 'Ekip bulunamadı' })
  put(@Param('id', ParseIntPipe) teamId: number, @Body() dto: PutTeamZoneDto) {
    return this.client.send<TeamZoneResponseDto>('putTeamZone', {
      teamId,
      area: dto.area,
    });
  }
  @Delete('teams/:id/zone')
  @Roles(AccountRole.ADMIN)
  @HttpCode(204)
  @ApiOperation({
    summary: 'Ekip bölgesini siler; mevcut ekibin bölgesi yoksa da 204 döner',
    description: 'İzin verilen roller: ADMIN.',
  })
  @ApiNoContentResponse({ description: 'Bölge silindi' })
  @ApiNotFoundResponse({ description: 'Ekip bulunamadı' })
  remove(@Param('id', ParseIntPipe) teamId: number) {
    return this.client
      .send('deleteTeamZone', teamId)
      .pipe(map(() => undefined));
  }
}
