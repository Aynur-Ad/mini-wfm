import { describe, it, expect, vi } from 'vitest';
import { of } from 'rxjs';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import type { WorkforceClient } from '../common/clients/workforce-client.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import {
  clearSessionCookie,
  readSessionCookie,
  requireSessionHeader,
  setSessionCookie,
  SESSION_COOKIE,
} from './browser-session.js';
import {
  REMEMBER_SESSION_SECONDS,
  BROWSER_SESSION_SECONDS,
} from './auth.constants.js';
const cookie = 'a'.repeat(32) + '.' + 'b'.repeat(64);
const request = (headers: Record<string, string> = {}) =>
  ({ headers }) as unknown as Request;
const response = () => ({
  cookie: vi.fn(),
  clearCookie: vi.fn(),
  setHeader: vi.fn(),
});
describe('Kalıcı oturum HTTP sınırı', () => {
  it('cookie HttpOnly / Strict olur; kalıcı oturumda sınırlı maxAge taşır', () => {
    const res = response();
    setSessionCookie(
      res as unknown as Response,
      cookie,
      new Date(Date.now() + 100000).toISOString(),
      true,
    );
    expect(res.cookie).toHaveBeenCalledWith(
      SESSION_COOKIE,
      cookie,
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'strict',
        path: '/api/auth',
        maxAge: expect.any(Number),
      }),
    );
    const temporary = response();
    setSessionCookie(
      temporary as unknown as Response,
      cookie,
      new Date(Date.now() + 100000).toISOString(),
      false,
    );
    expect(vi.mocked(temporary.cookie).mock.calls[0][2]).not.toHaveProperty(
      'maxAge',
    );
  });
  it('cookie biçimini doğrular ve yenileme/çıkışta çapraz site isteklerini reddeder', () => {
    expect(
      readSessionCookie(
        request({ cookie: `other=x; ${SESSION_COOKIE}=${cookie}` }),
      ),
    ).toBe(cookie);
    expect(
      readSessionCookie(request({ cookie: `${SESSION_COOKIE}=invalid` })),
    ).toBeUndefined();
    expect(() => requireSessionHeader(request())).toThrow();
    expect(() =>
      requireSessionHeader(
        request({ 'x-ekipera-session': '1', 'sec-fetch-site': 'cross-site' }),
      ),
    ).toThrow();
    expect(() =>
      requireSessionHeader(
        request({ 'x-ekipera-session': '1', 'sec-fetch-site': 'same-origin' }),
      ),
    ).not.toThrow();
  });
  it.each([true, false])(
    'rememberMe=%s sunucu süresini belirler; ham yenileme tokenı JSON yanıtına girmez',
    async (rememberMe) => {
      const send = vi
        .fn()
        .mockImplementation((pattern: string) =>
          of(
            pattern === 'validateCredentials'
              ? { id: 1, username: 'admin', role: 'ADMIN', isActive: true }
              : { expiresAt: new Date(Date.now() + 60000).toISOString() },
          ),
        );
      const auth = new AuthService(
        { send } as unknown as WorkforceClient,
        new JwtService({ secret: 'test-only-secret' }),
      );
      const controller = new AuthController(auth),
        res = response();
      const before = Date.now();
      const result = await controller.login(
        { username: 'admin', password: 'secret', rememberMe },
        request(),
        res as unknown as Response,
      );
      const stored = send.mock.calls.find(
        (call) => call[0] === 'createAuthSession',
      )![1] as { tokenHash: string; expiresAt: string };
      expect(Date.parse(stored.expiresAt) - before).toBeCloseTo(
        (rememberMe ? REMEMBER_SESSION_SECONDS : BROWSER_SESSION_SECONDS) *
          1000,
        -3,
      );
      expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(result.rememberMe).toBe(rememberMe);
      expect(result).not.toHaveProperty('cookie');
      expect(result.expiresIn).toBe(900);
    },
  );
  it('çıkış cookie alanlarını doğru path ile temizler', () => {
    const res = response();
    clearSessionCookie(res as unknown as Response);
    expect(res.clearCookie).toHaveBeenCalledWith(
      SESSION_COOKIE,
      expect.objectContaining({ path: '/api/auth', httpOnly: true }),
    );
  });
});
