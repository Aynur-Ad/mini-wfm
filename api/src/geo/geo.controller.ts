import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import { GeocodeService } from './geocode.service.js';
import { GeocodeQueryDto, GeocodeResponseDto } from './geocode.dto.js';

@ApiTags('Geo')
@ApiBearerAuth('access-token')
@Controller('geo')
export class GeoController {
  constructor(private readonly geocode: GeocodeService) {}
  @Get('geocode')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiOperation({
    summary: 'Türkiye içinde adres arar',
    description:
      'Kullanıcı tarafından başlatılan adres araması. En fazla 5 sonuç; cache/provider kaynak bilgisi. Nominatim kullanım politikası: https://operations.osmfoundation.org/policies/nominatim/ . Otomatik tamamlama veya toplu tarama için kullanılmaz. Sonuçlar OpenStreetMap verisidir; arayüzde © OpenStreetMap contributors atfı gösterilmelidir.',
  })
  @ApiOkResponse({ type: GeocodeResponseDto })
  @ApiBadRequestResponse({ description: 'q 3–200 karakter olmalı' })
  @ApiUnauthorizedResponse({ description: 'Geçerli oturum gerekli' })
  @ApiServiceUnavailableResponse({
    description: 'Nominatim hatası veya 5 saniyelik zaman aşımı',
  })
  search(@Query() dto: GeocodeQueryDto) {
    return this.geocode.search(dto.q);
  }
}
