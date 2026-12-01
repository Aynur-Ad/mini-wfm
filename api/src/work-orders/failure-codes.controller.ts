import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { timeout } from 'rxjs';
import { IsString, Matches } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator.js';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { AccountRole } from '../accounts/account-role.js';
class ParentCodeQuery {
  @IsString() @Matches(/^(ARZ|SBP|KNK)-\d{2}$/) parentId: string;
}
@ApiTags('Failure Codes')
@ApiBearerAuth('access-token')
@Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
@Controller('failure-codes')
export class FailureCodesController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly workforce: WorkforceClient,
  ) {}
  private find(field: string, parentId?: string) {
    return this.workforce
      .send('findFailureCodes', { field, parentId })
      .pipe(timeout(3000));
  }
  @Get('reasons')
  @ApiOperation({
    summary: 'Ekipera edas-v2 neden kodları (resmî EPDK kodları değildir)',
  })
  reasons() {
    return this.find('reasonCode');
  }
  @Get('causes') @ApiQuery({ name: 'parentId', example: 'ARZ-01' }) causes(
    @Query() query: ParentCodeQuery,
  ) {
    return this.find('causeCode', query.parentId);
  }
  @Get('root-causes') @ApiQuery({ name: 'parentId', example: 'SBP-01' }) roots(
    @Query() query: ParentCodeQuery,
  ) {
    return this.find('rootCauseCode', query.parentId);
  }
  @Get('resolutions')
  @ApiQuery({ name: 'parentId', example: 'KNK-02' })
  resolutions(@Query() query: ParentCodeQuery) {
    return this.find('resolutionCode', query.parentId);
  }
}
