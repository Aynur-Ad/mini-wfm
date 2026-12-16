import { RpcException } from '@nestjs/microservices';
export function bad(statusCode: number, message: string): never {
  throw new RpcException({ statusCode, message });
}
export function positiveId(value: unknown): number {
  if (!Number.isSafeInteger(value) || Number(value) < 1)
    bad(400, 'Geçersiz kimlik');
  return value as number;
}
export function quantity(value: unknown, unit: string) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 99999999999.99 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 0.00001 ||
    (unit === 'PIECE' && !Number.isInteger(value))
  )
    bad(
      400,
      unit === 'PIECE'
        ? 'Adet tam sayı olmalı'
        : 'Miktar pozitif ve en fazla iki ondalıklı olmalı',
    );
  return value;
}
export function pageQuery(q: { page?: number; limit?: number }) {
  const page = q.page ?? 1,
    limit = q.limit ?? 10;
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    bad(400, 'Geçersiz sayfalama');
  return { page, limit };
}
export function text(value: unknown, max: number) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    bad(400, 'Geçersiz metin');
  return value.trim();
}
