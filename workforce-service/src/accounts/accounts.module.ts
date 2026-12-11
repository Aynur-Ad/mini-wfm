import { AuthSession } from './entities/auth-session.entity.js';
import { AuthSessionsService } from './auth-sessions.service.js';
import { AuthSessionsController } from './auth-sessions.controller.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from './entities/account.entity.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Account, AuthSession])],
  controllers: [AccountsController, AuthSessionsController],
  providers: [AccountsService, AuthSessionsService],
})
export class AccountsModule {}
