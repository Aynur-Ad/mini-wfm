import type { Holiday } from '../../shifts/calc/holidays.js';
export function dateDay(value: string): number {
  const n = Date.parse(`${value}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(n) ||
    new Date(n).toISOString().slice(0, 10) !== value
  )
    throw new RangeError('Geçersiz tarih');
  return n / 86400000;
}
export function countWorkdays(
  start: string,
  end: string,
  holidays: readonly Holiday[],
): number {
  const a = dateDay(start),
    b = dateDay(end);
  if (b < a) throw new RangeError('Bitiş başlangıçtan önce olamaz');
  if (b - a > 30) throw new RangeError('İzin aralığı en fazla 31 gün olabilir');
  const days = new Map<string, number>();
  for (const h of holidays)
    days.set(h.date, Math.min(days.get(h.date) ?? 1, h.halfDay ? 0.5 : 0));
  let total = 0;
  for (let d = a; d <= b; d++) {
    const date = new Date(d * 86400000);
    if (![0, 6].includes(date.getUTCDay()))
      total += days.get(date.toISOString().slice(0, 10)) ?? 1;
  }
  return total;
}
