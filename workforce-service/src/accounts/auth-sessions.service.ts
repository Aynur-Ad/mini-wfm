import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { LessThanOrEqual, Repository } from 'typeorm';
import { timingSafeEqual } from 'node:crypto';
import { AuthSession } from './entities/auth-session.entity.js';
import { Account } from './entities/account.entity.js';
export interface SessionKey {
  sessionId: string;
  tokenHash: string;
}
export interface CreateSession extends SessionKey {
  accountId: number;
  expiresAt: string;
}
export interface RotateSession extends SessionKey {
  nextTokenHash: string;
}
function fail(): never {
  throw new RpcException({
    statusCode: 401,
    message: 'Oturum geçersiz veya süresi dolmuş',
  });
}
function valid(dto: SessionKey) {
  if (
    !dto ||
    !/^[a-f0-9]{32}$/.test(dto.sessionId) ||
    !/^[a-f0-9]{64}$/.test(dto.tokenHash)
  )
    fail();
}
@Injectable()
export class AuthSessionsService {
  constructor(
    @InjectRepository(AuthSession)
    private readonly sessions: Repository<AuthSession>,
  ) {}
  async create(dto: CreateSession) {
    valid(dto);
    const expiresAt = new Date(dto.expiresAt),
      now = Date.now();
    if (
      !Number.isInteger(dto.accountId) ||
      dto.accountId < 1 ||
      !Number.isFinite(expiresAt.getTime()) ||
      expiresAt.getTime() <= now ||
      expiresAt.getTime() > now + 30 * 86400000 + 5000
    )
      fail();
    return this.sessions.manager.transaction(async (manager) => {
      const account = await manager
        .getRepository(Account)
        .findOneBy({ id: dto.accountId, isActive: true });
      if (!account) fail();
      const repository = manager.getRepository(AuthSession);
      await repository.delete({ expiresAt: LessThanOrEqual(new Date()) });
      await repository.insert({
        sessionId: dto.sessionId,
        tokenHash: dto.tokenHash,
        accountId: account.id,
        expiresAt,
      });
      return { expiresAt };
    });
  }
  async rotate(dto: RotateSession) {
    valid(dto);
    if (!/^[a-f0-9]{64}$/.test(dto.nextTokenHash)) fail();
    return this.sessions.manager.transaction(async (manager) => {
      const repository = manager.getRepository(AuthSession);
      const session = await repository.findOne({
        where: { sessionId: dto.sessionId },
        select: {
          sessionId: true,
          tokenHash: true,
          accountId: true,
          expiresAt: true,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !session ||
        session.expiresAt.getTime() <= Date.now() ||
        !timingSafeEqual(
          Buffer.from(session.tokenHash, 'hex'),
          Buffer.from(dto.tokenHash, 'hex'),
        )
      )
        fail();
      const account = await manager
        .getRepository(Account)
        .findOneBy({ id: session.accountId, isActive: true });
      if (!account) fail();
      await repository.update(
        { sessionId: session.sessionId },
        { tokenHash: dto.nextTokenHash },
      );
      return {
        user: {
          id: account.id,
          username: account.username,
          role: account.role,
        },
        expiresAt: session.expiresAt,
      };
    });
  }
  async revoke(dto: SessionKey) {
    valid(dto);
    await this.sessions.manager.transaction(async (manager) => {
      await manager
        .getRepository(AuthSession)
        .delete({ sessionId: dto.sessionId, tokenHash: dto.tokenHash });
    });
    return { revoked: true };
  }
}
