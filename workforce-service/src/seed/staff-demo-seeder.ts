import type { DataSource } from 'typeorm';
import { DEFAULT_WORK_RULE_OPTIONS } from '../config/work-rules.config.js';
import type { RuleShift, WorkRulesOptions } from '../shifts/calc/work-rules.js';
import {
  selectStaffShifts,
  staffPerson,
  staffShiftPlan,
  staffWindow,
  STAFF_DEMO_NOTE,
  validateStaffOptions,
} from './staff-demo-data.js';
import type { StaffDemoOptions } from './staff-demo-data.js';

interface Person {
  id: number;
  registrationNumber: string;
  isActive: boolean;
}

export async function seedStaffDemo(
  db: DataSource,
  options: StaffDemoOptions,
  rules: WorkRulesOptions = DEFAULT_WORK_RULE_OPTIONS,
  now = new Date(),
) {
  validateStaffOptions(options);
  const window = staffWindow(now, options.weeks, rules.timezoneOffsetMinutes);
  const started = performance.now();
  const result = await db.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(47, 2027)');
    const actors = await manager.query<{ id: number }[]>(
      "SELECT id FROM workforce.account WHERE is_active=true AND role='ADMIN' ORDER BY id LIMIT 1",
    );
    if (!actors.length) throw new Error('Önce aktif bir ADMIN hesabı oluştur.');
    // Normal ekip/personel işlemlerindeki kilit sırasını koru.
    const teams = await manager.query<{ id: number }[]>(
      'SELECT id FROM workforce.team WHERE is_active=true ORDER BY id FOR UPDATE',
    );
    if (!teams.length) throw new Error('Önce en az bir aktif ekip oluştur.');
    const people = Array.from({ length: options.count }, (_, i) =>
      staffPerson(
        i,
        teams.map((team) => team.id),
      ),
    );
    const created = await manager.query<{ id: number }[]>(
      `INSERT INTO workforce.workforce_user (first_name,last_name,registration_number,team_id)
       SELECT "firstName","lastName","registrationNumber","teamId"
       FROM jsonb_to_recordset($1::jsonb) AS p("firstName" text,"lastName" text,"registrationNumber" text,"teamId" int)
       ON CONFLICT (registration_number) DO NOTHING RETURNING id`,
      [JSON.stringify(people)],
    );
    // Var olan personelin adı, ekibi, telefonu ve aktiflik durumu değiştirilmez.
    const selected = await manager.query<Person[]>(
      `SELECT id,registration_number AS "registrationNumber",is_active AS "isActive"
       FROM workforce.workforce_user WHERE registration_number=ANY($1::text[])
       ORDER BY id FOR UPDATE`,
      [people.map((person) => person.registrationNumber)],
    );
    const personIds = selected.map((person) => person.id);
    let deleted = 0;
    if (options.reset) {
      const [row] = await manager.query<{ count: number }[]>(
        `WITH deleted AS (
          DELETE FROM workforce.shift WHERE workforce_user_id=ANY($1::int[]) AND note=$2 RETURNING id
        ) SELECT count(*)::int AS count FROM deleted`,
        [personIds, STAFF_DEMO_NOTE],
      );
      deleted = row.count;
    }
    const existing = await manager.query<RuleShift[]>(
      `SELECT id,workforce_user_id AS "workforceUserId",start_at AS "startAt",end_at AS "endAt"
       FROM workforce.shift WHERE workforce_user_id=ANY($1::int[]) ORDER BY start_at,id`,
      [personIds],
    );
    const byPerson = new Map<number, RuleShift[]>();
    for (const shift of existing) {
      const list = byPerson.get(shift.workforceUserId) ?? [];
      list.push(shift);
      byPerson.set(shift.workforceUserId, list);
    }
    const indexByRegistration = new Map(
      people.map((person, i) => [person.registrationNumber, i]),
    );
    const shifts: RuleShift[] = [];
    let skippedOverlap = 0;
    let skippedRules = 0;
    for (const person of selected.filter((person) => person.isActive)) {
      const candidates = staffShiftPlan(
        person.id,
        indexByRegistration.get(person.registrationNumber)!,
        window.fromLocal,
        options.weeks,
        rules.timezoneOffsetMinutes,
      );
      const result = selectStaffShifts(
        byPerson.get(person.id) ?? [],
        candidates,
        rules,
      );
      shifts.push(...result.accepted);
      skippedOverlap += result.skippedOverlap;
      skippedRules += result.skippedRules;
    }
    // Geçmiş vardiyalar puantaj demosu içindir; çalışma kuralları yukarıda ortak hesaplayıcıyla kontrol edilir.
    for (let start = 0; start < shifts.length; start += 500) {
      await manager.query(
        `INSERT INTO workforce.shift (workforce_user_id,start_at,end_at,note,created_by_id)
         SELECT "workforceUserId","startAt","endAt",$2,$3
         FROM jsonb_to_recordset($1::jsonb) AS s("workforceUserId" int,"startAt" timestamptz,"endAt" timestamptz)`,
        [
          JSON.stringify(shifts.slice(start, start + 500)),
          STAFF_DEMO_NOTE,
          actors[0].id,
        ],
      );
    }
    return {
      createdPeople: created.length,
      reusedPeople: selected.length - created.length,
      inactivePeople: selected.filter((person) => !person.isActive).length,
      insertedShifts: shifts.length,
      deletedShifts: deleted,
      skippedOverlap,
      skippedRules,
    };
  });
  return {
    ...result,
    fromDate: window.fromDate,
    toDate: window.toDate,
    elapsedMs: Math.round(performance.now() - started),
  };
}
