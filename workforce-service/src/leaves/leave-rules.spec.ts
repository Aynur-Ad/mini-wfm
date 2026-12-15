import { describe, it, expect } from 'vitest';
import { countWorkdays } from './calc/workdays.js';
import { HOLIDAYS } from '../shifts/calc/holidays.js';
import { leaveTransition } from './leave-status.js';
import { touchesLeave } from './leave-guard.js';
describe('MWFM-64 plan örnekleri', () => {
  it.each([
    ['2026-10-26', '2026-10-30', 3.5],
    ['2026-10-30', '2026-11-02', 2],
    ['2026-10-31', '2026-11-01', 0],
    ['2026-12-15', '2026-12-15', 1],
  ])('iş günü %s–%s', (a, b, result) =>
    expect(countWorkdays(a as string, b as string, HOLIDAYS)).toBe(result),
  );
  it('bitiş başlangıçtan önce 400 için hata üretir', () =>
    expect(() =>
      countWorkdays('2026-12-15', '2026-12-14', HOLIDAYS),
    ).toThrow());
  it('tek geçiş tablosu rol ve başlangıç gününü doğrular', () => {
    expect(
      leaveTransition(
        'PENDING',
        'approve',
        'ADMIN',
        '2026-12-14',
        '2026-12-13',
      ),
    ).toBe('APPROVED');
    expect(
      leaveTransition(
        'APPROVED',
        'approve',
        'ADMIN',
        '2026-12-14',
        '2026-12-13',
      ),
    ).toMatchObject({ statusCode: 409 });
    expect(
      leaveTransition(
        'APPROVED',
        'cancel',
        'ADMIN',
        '2026-12-14',
        '2026-12-14',
      ),
    ).toMatchObject({ statusCode: 409 });
    expect(
      leaveTransition(
        'PENDING',
        'approve',
        'PLANNER',
        '2026-12-14',
        '2026-12-13',
      ),
    ).toMatchObject({ statusCode: 403 });
  });
  const leave = {
    workforceUserId: 1,
    startDate: '2026-12-14',
    endDate: '2026-12-18',
  };
  it.each([
    ['2026-12-17T05:00:00Z', '2026-12-17T13:00:00Z', true],
    ['2026-12-13T19:00:00Z', '2026-12-14T03:00:00Z', true],
    ['2026-12-13T11:00:00Z', '2026-12-13T19:00:00Z', false],
    ['2026-12-13T13:00:00Z', '2026-12-13T21:00:00Z', false],
  ])('yerel güne dokunan vardiya %s', (a, b, result) =>
    expect(
      touchesLeave(leave, new Date(a as string), new Date(b as string)),
    ).toBe(result),
  );
});
