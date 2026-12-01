import { ForbiddenException } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
export const SESSION_COOKIE = 'ekipera_session';
const options: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/api/auth',
};
export function readSessionCookie(req: Request): string | undefined {
  const value = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(SESSION_COOKIE + '='))
    ?.slice(SESSION_COOKIE.length + 1);
  return value && /^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value)
    ? value
    : undefined;
}
export function requireSessionHeader(req: Request) {
  if (
    req.headers['x-ekipera-session'] !== '1' ||
    req.headers['sec-fetch-site'] === 'cross-site'
  )
    throw new ForbiddenException('Oturum isteği reddedildi');
}
export function setSessionCookie(
  res: Response,
  value: string,
  expiresAt: string,
  persistent: boolean,
) {
  res.cookie(SESSION_COOKIE, value, {
    ...options,
    ...(persistent
      ? { maxAge: Math.max(0, Date.parse(expiresAt) - Date.now()) }
      : {}),
  });
  // Persistence is not a credential and is only read server-side alongside the session.
  res.cookie('ekipera_persistent', persistent ? '1' : '0', {
    ...options,
    ...(persistent
      ? { maxAge: Math.max(0, Date.parse(expiresAt) - Date.now()) }
      : {}),
  });
  res.setHeader('Cache-Control', 'no-store');
}
export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, options);
  res.clearCookie('ekipera_persistent', options);
  res.setHeader('Cache-Control', 'no-store');
}
export function isPersistent(req: Request) {
  return (
    req.headers.cookie
      ?.split(';')
      .some((part) => part.trim() === 'ekipera_persistent=1') ?? false
  );
}
