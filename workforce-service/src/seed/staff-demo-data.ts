import type { RuleShift, WorkRulesOptions } from '../shifts/calc/work-rules.js';
import { checkWorkRules } from '../shifts/calc/work-rules.js';
import { validShiftDuration } from '../shifts/calc/shift-interval.js';

export const STAFF_DEMO_NOTE = '[DEMO-PERSONEL-VARDIYA] Örnek çalışma planı';
export interface StaffDemoOptions {
  count: number;
  weeks: number;
  reset: boolean;
}
const DAY = 86400000;
const firstNames = [
  'Elif',
  'Ahmet',
  'Zeynep',
  'Mehmet',
  'Ayşe',
  'Emre',
  'Ece',
  'Burak',
  'Selin',
  'Can',
  'Derya',
  'Mert',
  'İrem',
  'Oğuz',
  'Deniz',
  'Kerem',
  'Aslı',
  'Onur',
  'Ceren',
  'Serkan',
];
const lastNames = [
  'Yılmaz',
  'Kaya',
  'Demir',
  'Çelik',
  'Şahin',
  'Yıldız',
  'Aydın',
  'Arslan',
  'Doğan',
  'Kılıç',
  'Aslan',
  'Çetin',
  'Kara',
  'Koç',
  'Kurt',
  'Özdemir',
  'Polat',
  'Aksoy',
  'Eren',
  'Güneş',
];

export function validateStaffOptions(options: StaffDemoOptions) {
  if (
    !Number.isSafeInteger(options.count) ||
    options.count < 1 ||
    options.count > 500
  ) {
    throw new Error('Personel sayısı 1–500 arasında bir tam sayı olmalı.');
  }
  if (
    !Number.isSafeInteger(options.weeks) ||
    options.weeks < 1 ||
    options.weeks > 12
  ) {
    throw new Error('Hafta sayısı 1–12 arasında bir tam sayı olmalı.');
  }
  if (typeof options.reset !== 'boolean')
    throw new Error('Geçersiz reset seçeneği.');
}

export function parseStaffDemoArgs(args: string[]): StaffDemoOptions {
  const result = { count: 40, weeks: 4, reset: false };
  const seen = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') continue;
    if (arg === '--reset' && !seen.has('reset')) {
      result.reset = true;
      seen.add('reset');
      continue;
    }
    const match = /^(--count|--weeks)(?:=(.*))?$/.exec(arg);
    if (!match)
      throw new Error(
        'Kullanım: pnpm seed:staff [--count 40] [--weeks 4] [--reset]',
      );
    const key = match[1] === '--count' ? 'count' : 'weeks';
    const value = match[2] ?? args[++i];
    if (seen.has(key) || !value || !/^\d+$/.test(value))
      throw new Error(`Geçersiz ${match[1]} değeri.`);
    result[key] = Number(value);
    seen.add(key);
  }
  validateStaffOptions(result);
  return result;
}

export function staffPerson(index: number, teamIds: readonly number[]) {
  if (!teamIds.length) throw new Error('En az bir aktif ekip gerekli.');
  return {
    firstName: firstNames[index % firstNames.length],
    lastName:
      lastNames[
        (Math.floor(index / firstNames.length) + index) % lastNames.length
      ],
    registrationNumber: `DEMO-P-${String(index + 1).padStart(5, '0')}`,
    teamId: teamIds[index % teamIds.length],
  };
}

export function staffWindow(now: Date, weeks: number, offsetMinutes: number) {
  if (
    !Number.isFinite(now.getTime()) ||
    !Number.isInteger(offsetMinutes) ||
    Math.abs(offsetMinutes) > 840
  ) {
    throw new Error('Geçersiz tarih veya saat dilimi.');
  }
  const local = new Date(now.getTime() + offsetMinutes * 60000);
  const midnight = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
  );
  const monday = midnight - ((local.getUTCDay() + 6) % 7) * DAY;
  const fromLocal = monday - (weeks > 1 ? 7 * DAY : 0);
  return {
    fromLocal,
    fromDate: new Date(fromLocal).toISOString().slice(0, 10),
    toDate: new Date(fromLocal + (weeks * 7 - 1) * DAY)
      .toISOString()
      .slice(0, 10),
  };
}

export function staffShiftPlan(
  personId: number,
  personIndex: number,
  fromLocal: number,
  weeks: number,
  offsetMinutes: number,
): RuleShift[] {
  // Kişi başına sabit saat: gruplar arasında günlük geçiş ve dinlenme ihlali oluşmaz.
  const startHour = [7, 9, 15][personIndex % 3];
  const shifts: RuleShift[] = [];
  for (let week = 0; week < weeks; week++) {
    for (let weekday = 0; weekday < 5; weekday++) {
      const start =
        fromLocal +
        (week * 7 + weekday) * DAY +
        startHour * 3600000 -
        offsetMinutes * 60000;
      shifts.push({
        workforceUserId: personId,
        startAt: new Date(start),
        endAt: new Date(start + 8 * 3600000),
      });
    }
  }
  return shifts;
}

export function selectStaffShifts(
  existing: readonly RuleShift[],
  candidates: readonly RuleShift[],
  rules: WorkRulesOptions,
) {
  const accepted: RuleShift[] = [];
  let skippedOverlap = 0;
  let skippedRules = 0;
  for (const candidate of candidates) {
    if (!validShiftDuration(candidate.startAt, candidate.endAt))
      throw new Error('Geçersiz demo vardiya süresi.');
    const previous = [...existing, ...accepted];
    if (
      previous.some(
        (shift) =>
          shift.workforceUserId === candidate.workforceUserId &&
          shift.startAt < candidate.endAt &&
          shift.endAt > candidate.startAt,
      )
    ) {
      skippedOverlap++;
      continue;
    }
    if (checkWorkRules(previous, [candidate], rules).length) {
      skippedRules++;
      continue;
    }
    accepted.push(candidate);
  }
  return { accepted, skippedOverlap, skippedRules };
}
