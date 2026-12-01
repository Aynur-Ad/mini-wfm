import type { Request, Response } from 'express';
import { Req, Res } from '@nestjs/common';
import {
  readSessionCookie,
  setSessionCookie,
  clearSessionCookie,
  requireSessionHeader,
  isPersistent,
} from './browser-session.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiHeader,
  ApiForbiddenResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { AuthUser } from './auth-user.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { AuthUserDto, LoginResponseDto } from './dto/login-response.dto.js';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Giriş yapar; 15 dakikalık erişim ve tarayıcı oturumu oluşturur',
    description: 'Herkese açık; token gerekmez.',
  })
  @ApiOkResponse({ type: LoginResponseDto })
  @ApiBadRequestResponse({ description: 'İstek gövdesi geçersiz' })
  @ApiUnauthorizedResponse({ description: 'Kullanıcı adı veya şifre hatalı' })
  @ApiServiceUnavailableResponse({
    description: 'Workforce-service kullanılamıyor',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto);
    const session = await this.auth.createBrowserSession(
      result.user,
      dto.rememberMe === true,
      readSessionCookie(req),
    );
    setSessionCookie(
      res,
      session.cookie,
      session.expiresAt,
      dto.rememberMe === true,
    );
    return {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
      rememberMe: dto.rememberMe === true,
      sessionExpiresAt: session.expiresAt,
    };
  }
  @Public()
  @Post('refresh')
  @ApiHeader({
    name: 'X-Ekipera-Session',
    required: true,
    example: '1',
    description: 'Tarayıcı yenileme isteği için zorunlu başlık',
  })
  @ApiUnauthorizedResponse({
    description: 'Oturum geçersiz veya süresi dolmuş',
  })
  @ApiForbiddenResponse({
    description: 'Oturum isteği başlığı eksik veya çapraz site isteği',
  })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'HttpOnly tarayıcı oturumunu yeniler; token her kullanımda döner',
  })
  @ApiOkResponse({ type: LoginResponseDto })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    requireSessionHeader(req);
    const result = await this.auth.refresh(readSessionCookie(req));
    setSessionCookie(res, result.cookie, result.expiresAt, isPersistent(req));
    return {
      ...result.response,
      rememberMe: isPersistent(req),
      sessionExpiresAt: result.expiresAt,
    };
  }
  @Public()
  @Post('logout')
  @ApiHeader({ name: 'X-Ekipera-Session', required: true, example: '1' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Bu tarayıcının yenileme oturumunu iptal eder' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    requireSessionHeader(req);
    await this.auth.logout(readSessionCookie(req));
    clearSessionCookie(res);
  }

  @Get('me')
  @Roles(AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Token sahibinin kimliğini döndürür',
    description: 'İzin verilen roller: ADMIN, PLANNER, VIEWER.',
  })
  @ApiOkResponse({ type: AuthUserDto })
  @ApiUnauthorizedResponse({
    description: 'Token yok, geçersiz veya süresi dolmuş',
  })
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
