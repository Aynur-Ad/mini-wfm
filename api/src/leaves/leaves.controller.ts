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
import { ApiBearerAuth, ApiTags, ApiConflictResponse } from '@nestjs/swagger';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole as R } from '../accounts/account-role.js';
import {
  CreateLeaveDto,
  LeaveQueryDto,
  LeaveDecisionDto,
} from './leaves.dto.js';
@ApiTags('Leaves')
@ApiBearerAuth('access-token')
@ApiConflictResponse({
  description: 'İzin/vardiya çakışması veya güncellenmiş talep',
})
@Controller('leaves')
export class LeavesController {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly client: WorkforceClient,
  ) {}
  @Get() @Roles(R.ADMIN, R.PLANNER, R.VIEWER) list(@Query() q: LeaveQueryDto) {
    return this.client.send('listLeaves', q);
  }
  @Get(':id') @Roles(R.ADMIN, R.PLANNER, R.VIEWER) find(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('findLeave', id);
  }
  @Post() @Roles(R.ADMIN, R.PLANNER) create(@Body() d: CreateLeaveDto) {
    return this.client.send('createLeave', d);
  }
  @Post(':id/approve') @HttpCode(200) @Roles(R.ADMIN) approve(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('decideLeave', { id, action: 'approve' });
  }
  @Post(':id/reject') @HttpCode(200) @Roles(R.ADMIN) reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() d: LeaveDecisionDto,
  ) {
    return this.client.send('decideLeave', {
      id,
      action: 'reject',
      note: d.note,
    });
  }
  @Post(':id/cancel') @HttpCode(200) @Roles(R.ADMIN, R.PLANNER) cancel(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.client.send('decideLeave', { id, action: 'cancel' });
  }
}
