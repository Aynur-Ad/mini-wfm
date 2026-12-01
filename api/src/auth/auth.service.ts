import { createHash, randomBytes } from 'node:crypto';
import {
  BROWSER_SESSION_SECONDS,
  REMEMBER_SESSION_SECONDS,
} from './auth.constants.js';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { firstValueFrom, timeout } from 'rxjs';
import { WorkforceClient } from '../common/clients/workforce-client.js';
import { readAuthUser } from './auth-user.js';
import { ACCESS_TOKEN_TTL_SECONDS, JWT_ALGORITHM } from './auth.constants.js';
import type { LoginDto } from './dto/login.dto.js';
import type { LoginResponseDto } from './dto/login-response.dto.js';

function credentialsRejected(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  if ('statusCode' in error && error.statusCode === 401) return true;
  return (
    'error' in error &&
    typeof error.error === 'object' &&
    error.error !== null &&
    'statusCode' in error.error &&
    error.error.statusCode === 401
  );
}

@Injectable()
export class AuthService {
  constructor(
    @Inject('WORKFORCE_SERVICE') private readonly workforce: WorkforceClient,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto): Promise<LoginResponseDto> {
    let account: unknown;
    try {
      account = await firstValueFrom(
        this.workforce
          .send<unknown>('validateCredentials', {
            username: dto.username,
            password: dto.password,
          })
          .pipe(timeout(5000)),
      );
    } catch (error) {
      if (credentialsRejected(error))
        throw new UnauthorizedException('Kullanıcı adı veya şifre hatalı');
      // Bağlantı hataları mevcut filter tarafından 503'e çevrilir; 401 ile karıştırılmaz.
      throw error;
    }
    const user = readAuthUser(account);
    if (
      !user ||
      typeof account !== 'object' ||
      account === null ||
      !('isActive' in account) ||
      account.isActive !== true
    ) {
      throw new UnauthorizedException('Kullanıcı adı veya şifre hatalı');
    }
    const accessToken = await this.jwt.signAsync(user, {
      algorithm: JWT_ALGORITHM,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
    return { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, user };
  }

  private hash(secret: string) {
    return createHash('sha256').update(secret).digest('hex');
  }
  private key(cookie: string | undefined) {
    const match = cookie
      ? /^([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(cookie)
      : null;
    return match
      ? { sessionId: match[1], tokenHash: this.hash(match[2]) }
      : undefined;
  }
  async createBrowserSession(
    user: { id: number },
    rememberMe: boolean,
    oldCookie?: string,
  ) {
    if (this.key(oldCookie)) await this.logout(oldCookie);
    const sessionId = randomBytes(16).toString('hex'),
      secret = randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() +
        (rememberMe ? REMEMBER_SESSION_SECONDS : BROWSER_SESSION_SECONDS) *
          1000,
    ).toISOString();
    await firstValueFrom(
      this.workforce
        .send('createAuthSession', {
          sessionId,
          tokenHash: this.hash(secret),
          accountId: user.id,
          expiresAt,
        })
        .pipe(timeout(5000)),
    );
    return { cookie: sessionId + '.' + secret, expiresAt };
  }
  async refresh(cookie: string | undefined) {
    const key = this.key(cookie);
    if (!key) throw new UnauthorizedException('Oturum bulunamadı');
    const secret = randomBytes(32).toString('hex');
    const result = await firstValueFrom(
      this.workforce
        .send<{ user: unknown; expiresAt: string }>('rotateAuthSession', {
          ...key,
          nextTokenHash: this.hash(secret),
        })
        .pipe(timeout(5000)),
    );
    const user = readAuthUser(result.user);
    if (!user) throw new UnauthorizedException('Oturum geçersiz');
    const accessToken = await this.jwt.signAsync(user, {
      algorithm: JWT_ALGORITHM,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
    return {
      cookie: key.sessionId + '.' + secret,
      expiresAt: result.expiresAt,
      response: { accessToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, user },
    };
  }
  async logout(cookie: string | undefined) {
    const key = this.key(cookie);
    if (key)
      await firstValueFrom(
        this.workforce.send('revokeAuthSession', key).pipe(timeout(5000)),
      );
  }
}
