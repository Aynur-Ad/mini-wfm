import { WorkOrderCodePageDto } from './dto/work-order-code-response.dto.js';
import {
  CatalogMutationDto,
  UpdateWorkOrderCodeDto,
} from './catalog-mutation.dto.js';
import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { timeout } from 'rxjs';
import {
  IsString,
  IsBoolean,
  IsIn,
  Matches,
  IsOptional,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsArray,
  ArrayMaxSize,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { Roles } from '../common/decorators/roles.decorator.js';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { AccountRole } from '../accounts/account-role.js';
export class CodePageQuery {
  @ApiPropertyOptional({ example: 'CZM-01' })
  @IsOptional()
  @Matches(/^CZM-[A-Z0-9]{2}$/)
  resolutionCode?: string;
  @ApiPropertyOptional({
    type: Boolean,
    description: 'Seçili tüm alanlarla, seçim sırası olmadan filtrele',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  flexible?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^ARZ-[A-Z0-9]{2}$/)
  reasonCode?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^SBP-[A-Z0-9]{2}$/)
  causeCode?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^KNK-[A-Z0-9]{2}$/)
  rootCauseCode?: string;
  @ApiPropertyOptional({
    type: Boolean,
    description: 'Yalnız Admin: zincirden bağımsız kod tanımları',
  })
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  definitionsOnly?: boolean;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Yalnız Admin: pasif kayıtları da getir',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  includeInactive?: boolean;
  @ApiPropertyOptional({
    maxLength: 240,
    description: 'Kod veya açıklama araması',
  })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  search?: string;
  @ApiPropertyOptional({
    type: 'integer',
    default: 1,
    minimum: 1,
    maximum: 100000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page?: number;
  @ApiPropertyOptional({
    type: 'integer',
    default: 40,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
class CodeLookupDto {
  @ApiProperty({ type: [String], maxItems: 200, example: ['ARZ-01', 'KNK-02'] })
  @IsArray()
  @ArrayMaxSize(200)
  @Matches(/^(ARZ|SBP|KNK|CZM)-[A-Z0-9]{2}$/, { each: true })
  ids: string[];
}
class MappingLookupQuery {
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  mappingCode: string;
  @ApiPropertyOptional({
    enum: ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'],
  })
  @IsOptional()
  @IsIn(['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'])
  field?: string;
}
export class ParentCodeQuery extends CodePageQuery {
  @IsOptional()
  @IsString()
  @Matches(/^(ARZ|SBP|KNK)-[A-Z0-9]{2}$/)
  parentId?: string;
}
@ApiTags('Work Order Codes')
@ApiBearerAuth('access-token')
@Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
@Controller()
export class FailureCodesController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly workforce: WorkforceClient,
  ) {}
  private find(field: string, parentId?: string, options?: CodePageQuery) {
    return this.workforce
      .send('listWorkOrderCodes', {
        field,
        parentId,
        ...(options ? { options } : {}),
      })
      .pipe(timeout(3000));
  }
  @Get('work-order-reasons')
  @ApiOkResponse({ type: WorkOrderCodePageDto })
  @ApiOperation({
    summary: 'Ekipera edas-v2 neden kodları (resmî EPDK kodları değildir)',
  })
  reasons(@Query() query?: CodePageQuery) {
    return this.find('reasonCode', undefined, query);
  }
  @Get('work-order-causes')
  @ApiOkResponse({ type: WorkOrderCodePageDto })
  @ApiQuery({
    name: 'parentId',
    type: String,
    required: false,
    example: 'ARZ-01',
  })
  causes(@Query() query: ParentCodeQuery) {
    return this.find('causeCode', query.parentId, {
      ...(query.flexible !== undefined ? { flexible: query.flexible } : {}),
      ...(query.resolutionCode ? { resolutionCode: query.resolutionCode } : {}),
      ...(query.reasonCode ? { reasonCode: query.reasonCode } : {}),
      ...(query.causeCode ? { causeCode: query.causeCode } : {}),
      ...(query.rootCauseCode ? { rootCauseCode: query.rootCauseCode } : {}),
      ...(query.definitionsOnly !== undefined
        ? { definitionsOnly: query.definitionsOnly }
        : {}),
      search: query.search,
      page: query.page,
      limit: query.limit,
      includeInactive: query.includeInactive,
    });
  }
  @Get('work-order-root-causes')
  @ApiOkResponse({ type: WorkOrderCodePageDto })
  @ApiQuery({
    name: 'parentId',
    type: String,
    required: false,
    example: 'SBP-01',
  })
  roots(@Query() query: ParentCodeQuery) {
    return this.find('rootCauseCode', query.parentId, {
      ...(query.flexible !== undefined ? { flexible: query.flexible } : {}),
      ...(query.resolutionCode ? { resolutionCode: query.resolutionCode } : {}),
      ...(query.reasonCode ? { reasonCode: query.reasonCode } : {}),
      ...(query.causeCode ? { causeCode: query.causeCode } : {}),
      ...(query.rootCauseCode ? { rootCauseCode: query.rootCauseCode } : {}),
      ...(query.definitionsOnly !== undefined
        ? { definitionsOnly: query.definitionsOnly }
        : {}),
      search: query.search,
      page: query.page,
      limit: query.limit,
      includeInactive: query.includeInactive,
    });
  }
  @Get('work-order-resolutions')
  @ApiOkResponse({ type: WorkOrderCodePageDto })
  @ApiQuery({
    name: 'parentId',
    type: String,
    required: false,
    example: 'KNK-02',
  })
  resolutions(@Query() query: ParentCodeQuery) {
    return this.find('resolutionCode', query.parentId, {
      ...(query.flexible !== undefined ? { flexible: query.flexible } : {}),
      ...(query.resolutionCode ? { resolutionCode: query.resolutionCode } : {}),
      ...(query.reasonCode ? { reasonCode: query.reasonCode } : {}),
      ...(query.causeCode ? { causeCode: query.causeCode } : {}),
      ...(query.rootCauseCode ? { rootCauseCode: query.rootCauseCode } : {}),
      ...(query.definitionsOnly !== undefined
        ? { definitionsOnly: query.definitionsOnly }
        : {}),
      search: query.search,
      page: query.page,
      limit: query.limit,
      includeInactive: query.includeInactive,
    });
  }
  @Get('catalog-filters/by-mapping-code')
  @ApiQuery({
    name: 'mappingCode',
    type: String,
    required: true,
    maxLength: 100,
  })
  @ApiOperation({
    summary:
      'Normalize edilmiş mapping koduna göre yalnız aktif kayıtları getirir',
  })
  byMappingCode(@Query() query: MappingLookupQuery) {
    return this.workforce
      .send('findActiveCodeByMappingCode', {
        mappingCode: query.mappingCode,
        field: query.field,
      })
      .pipe(timeout(3000));
  }
  private updateCode(field: string, id: number, dto: UpdateWorkOrderCodeDto) {
    const { expectedRevision, ...values } = dto;
    const patch = {
      code: values.code,
      name: values.name,
      nameEn: values.nameEn,
      mappingCode: values.mapping_code,
      isActive: values.is_active,
    };
    return this.workforce
      .send('updateWorkOrderCode', { field, id, patch, expectedRevision })
      .pipe(timeout(10000));
  }
  @Patch('work-order-reasons/:id')
  @Roles(AccountRole.ADMIN)
  updateReason(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkOrderCodeDto,
  ) {
    return this.updateCode('reasonCode', id, dto);
  }
  @Patch('work-order-causes/:id')
  @Roles(AccountRole.ADMIN)
  updateCause(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkOrderCodeDto,
  ) {
    return this.updateCode('causeCode', id, dto);
  }
  @Patch('work-order-root-causes/:id')
  @Roles(AccountRole.ADMIN)
  updateRootCause(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkOrderCodeDto,
  ) {
    return this.updateCode('rootCauseCode', id, dto);
  }
  @Patch('work-order-resolutions/:id')
  @Roles(AccountRole.ADMIN)
  updateResolution(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateWorkOrderCodeDto,
  ) {
    return this.updateCode('resolutionCode', id, dto);
  }
  @Get('catalog-filters/metadata')
  @ApiOperation({
    summary: 'Hafif katalog revizyon bilgisi; kod listesi içermez',
  })
  metadata() {
    return this.workforce
      .send('getCatalogFilterMetadata', {})
      .pipe(timeout(3000));
  }
  @Post('catalog-filters/lookup')
  @ApiOperation({
    summary: 'Yalnız istenen kodların etiketleri; arşivlenmiş kayıtlar dahil',
  })
  lookup(@Body() dto: CodeLookupDto) {
    return this.workforce.send('lookupWorkOrderCodes', dto).pipe(timeout(3000));
  }
  @Get('catalog-filters/export')
  @ApiOperation({
    summary:
      'İsteğe bağlı tam JSON dışa aktarma; normal ekran açılışında kullanılmaz',
  })
  catalog() {
    return this.workforce.send('exportCatalogFilter', {}).pipe(timeout(10000));
  }
  @Post('catalog-filters/actions')
  @Roles(AccountRole.ADMIN)
  @ApiOperation({
    summary: 'Yalnız Admin: kod tanımı veya zincir bağlantısı yönetimi',
  })
  mutate(@Body() dto: CatalogMutationDto) {
    const { expectedRevision, ...action } = dto;
    return this.workforce
      .send('mutateCatalogFilter', { action, expectedRevision })
      .pipe(timeout(10000));
  }
}
