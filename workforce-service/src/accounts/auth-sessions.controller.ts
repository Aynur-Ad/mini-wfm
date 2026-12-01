import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AuthSessionsService } from './auth-sessions.service.js';
import type {
  CreateSession,
  RotateSession,
  SessionKey,
} from './auth-sessions.service.js';
@Controller()
export class AuthSessionsController {
  constructor(private readonly sessions: AuthSessionsService) {}
  @MessagePattern('createAuthSession') create(@Payload() dto: CreateSession) {
    return this.sessions.create(dto);
  }
  @MessagePattern('rotateAuthSession') rotate(@Payload() dto: RotateSession) {
    return this.sessions.rotate(dto);
  }
  @MessagePattern('revokeAuthSession') revoke(@Payload() dto: SessionKey) {
    return this.sessions.revoke(dto);
  }
}
