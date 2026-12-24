import { ForbiddenException } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
export const SESSION_COOKIE = 'wfm_session';
const persistentCookie = 'wfm_persistent';
// Eski oturumlar ilk başarılı yenilemede yeni anahtarlara taşınır.
const legacyCookie = 'ekipera_session';
const legacyPersistent = 'ekipera_persistent';
const options: CookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/api/auth',
};
function cookie(req: Request, key: string) {
  return req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(key + '='))
    ?.slice(key.length + 1);
}
export function readSessionCookie(req: Request): string | undefined {
  const value = cookie(req, SESSION_COOKIE) ?? cookie(req, legacyCookie);
  return value && /^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value)
    ? value
    : undefined;
}
export function requireSessionHeader(req: Request) {
  if (
    (req.headers['x-wfm-session'] ?? req.headers['x-ekipera-session']) !== '1' ||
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
  res.cookie(persistentCookie, persistent ? '1' : '0', {
    ...options,
    ...(persistent
      ? { maxAge: Math.max(0, Date.parse(expiresAt) - Date.now()) }
      : {}),
  });
  res.clearCookie(legacyCookie, options);
  res.clearCookie(legacyPersistent, options);
  res.setHeader('Cache-Control', 'no-store');
}
export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, options);
  res.clearCookie(persistentCookie, options);
  res.clearCookie(legacyCookie, options);
  res.clearCookie(legacyPersistent, options);
  res.setHeader('Cache-Control', 'no-store');
}
export function isPersistent(req: Request) {
  const key = cookie(req, SESSION_COOKIE) === undefined
    ? legacyPersistent
    : persistentCookie;
  return cookie(req, key) === '1';
}
