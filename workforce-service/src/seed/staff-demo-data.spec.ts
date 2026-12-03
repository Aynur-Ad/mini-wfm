import { describe, expect, it } from 'vitest';
import { DEFAULT_WORK_RULE_OPTIONS } from '../config/work-rules.config.js';
import { checkWorkRules } from '../shifts/calc/work-rules.js';
import type { RuleShift } from '../shifts/calc/work-rules.js';
import {
  parseStaffDemoArgs,
  selectStaffShifts,
  staffPerson,
  staffShiftPlan,
  staffWindow,
} from './staff-demo-data.js';

const rules = { ...DEFAULT_WORK_RULE_OPTIONS };
const now = new Date('2026-12-03T12:00:00Z');
const shift = (start: string, end: string, workforceUserId = 1): RuleShift => ({
  workforceUserId,
  startAt: new Date(start),
  endAt: new Date(end),
});

describe('Personel ve vardiya demo planı', () => {
  it('40 personel, 4 hafta varsayılanı ve parametreleri kabul eder', () => {
    expect(parseStaffDemoArgs([])).toEqual({
      count: 40,
      weeks: 4,
      reset: false,
    });
    expect(
      parseStaffDemoArgs(['--', '--count', '12', '--weeks=2', '--reset']),
    ).toEqual({ count: 12, weeks: 2, reset: true });
  });
  it.each([
    ['--count', '0'],
    ['--count', '501'],
    ['--count', '1.5'],
    ['--count', 'NaN'],
    ['--weeks', '0'],
    ['--weeks', '13'],
    ['--weeks', '-1'],
    ['--count'],
    ['--reset', '--reset'],
    ['--unknown'],
    ['--count=2', '--count=3'],
    ['--weeks', '--reset'],
  ])('geçersiz argümanlar reddedilir: %j', (...args: string[]) => {
    expect(() => parseStaffDemoArgs(args)).toThrow();
  });
  it('siciller benzersizdir, ekipler dengeli dağılır ve telefon üretilmez', () => {
    const people = Array.from({ length: 40 }, (_, i) =>
      staffPerson(i, [3, 5, 8]),
    );
    expect(
      new Set(people.map((person) => person.registrationNumber)).size,
    ).toBe(40);
    expect(people[0]).toMatchObject({
      registrationNumber: 'DEMO-P-00001',
      teamId: 3,
    });
    expect(people.filter((person) => person.teamId === 3)).toHaveLength(14);
    expect(people.filter((person) => person.teamId === 5)).toHaveLength(13);
    expect(people.filter((person) => person.teamId === 8)).toHaveLength(13);
    expect(() => staffPerson(0, [])).toThrow();
  });
  it('geçen hafta, bu hafta ve sonraki iki haftayı Türkiye saatinde planlar', () => {
    const window = staffWindow(now, 4, 180);
    expect(window).toMatchObject({
      fromDate: '2026-11-23',
      toDate: '2026-12-20',
    });
    const all = Array.from({ length: 40 }, (_, i) =>
      staffShiftPlan(i + 1, i, window.fromLocal, 4, 180),
    ).flat();
    expect(all).toHaveLength(800);
    expect(all[0].startAt.toISOString()).toBe('2026-11-23T04:00:00.000Z');
    expect(all[0].endAt.toISOString()).toBe('2026-11-23T12:00:00.000Z');
    expect(
      all.every(
        (s) =>
          ![0, 6].includes(
            new Date(s.startAt.getTime() + 180 * 60000).getUTCDay(),
          ),
      ),
    ).toBe(true);
    expect(checkWorkRules([], all, rules)).toEqual([]);
    const hours = new Set(
      all.map((s) => new Date(s.startAt.getTime() + 180 * 60000).getUTCHours()),
    );
    expect(hours).toEqual(new Set([7, 9, 15]));
  });
  it('yerelde pazartesiye geçişi UTC gününden bağımsız hesaplar; tek hafta günceldir', () => {
    expect(staffWindow(new Date('2026-12-06T22:30:00Z'), 1, 180)).toMatchObject(
      { fromDate: '2026-12-07', toDate: '2026-12-13' },
    );
    expect(staffWindow(new Date('2027-01-01T00:00:00Z'), 4, 180).fromDate).toBe(
      '2026-12-21',
    );
    expect(() => staffWindow(new Date('invalid'), 4, 180)).toThrow();
  });
  it('tekrar çalıştırmada aynı vardiyaları çoğaltmaz ve girdileri değiştirmez', () => {
    const window = staffWindow(now, 4, 180);
    const plan = staffShiftPlan(1, 0, window.fromLocal, 4, 180);
    const before = JSON.stringify(plan);
    const result = selectStaffShifts(plan, plan, rules);
    expect(result).toMatchObject({
      accepted: [],
      skippedOverlap: 20,
      skippedRules: 0,
    });
    expect(JSON.stringify(plan)).toBe(before);
  });
  it('manuel vardiyayla çakışmayı ve yetersiz dinlenmeyi ayırt eder', () => {
    const candidate = shift('2026-12-03T04:00:00Z', '2026-12-03T12:00:00Z');
    expect(
      selectStaffShifts(
        [shift('2026-12-03T06:00:00Z', '2026-12-03T14:00:00Z')],
        [candidate],
        rules,
      ),
    ).toMatchObject({ accepted: [], skippedOverlap: 1 });
    expect(
      selectStaffShifts(
        [shift('2026-12-02T15:00:00Z', '2026-12-02T23:00:00Z')],
        [candidate],
        rules,
      ),
    ).toMatchObject({ accepted: [], skippedRules: 1 });
    expect(
      selectStaffShifts(
        [shift('2026-12-02T09:00:00Z', '2026-12-02T17:00:00Z')],
        [candidate],
        rules,
      ).accepted,
    ).toHaveLength(1);
  });
  it('özel haftalık saat ve ardışık gün sınırlarına uyar', () => {
    const window = staffWindow(now, 1, 180);
    const plan = staffShiftPlan(1, 0, window.fromLocal, 1, 180);
    const limited = { ...rules, maxWeeklyHours: 16, maxConsecutiveDays: 2 };
    const result = selectStaffShifts([], plan, limited);
    expect(result.accepted).toHaveLength(2);
    expect(result.skippedRules).toBe(3);
    expect(checkWorkRules([], result.accepted, limited)).toEqual([]);
  });
});
