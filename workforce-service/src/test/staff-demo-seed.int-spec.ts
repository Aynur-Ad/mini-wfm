import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { seedStaffDemo } from '../seed/staff-demo-seeder.js';
import { STAFF_DEMO_NOTE } from '../seed/staff-demo-data.js';
import { DEFAULT_WORK_RULE_OPTIONS } from '../config/work-rules.config.js';
import { checkWorkRules } from '../shifts/calc/work-rules.js';
import type { RuleShift } from '../shifts/calc/work-rules.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { Shift } from '../shifts/entities/shift.entity.js';
import { Team } from '../teams/entities/team.entity.js';

const now = new Date('2026-12-03T12:00:00Z');
const options = { count: 40, weeks: 4, reset: false };
describe('Personel/vardiya demo üretici — PostgreSQL', () => {
  let db: PostgresTestDatabase | undefined;
  let actorId: number;
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
  });
  beforeEach(async () => {
    const [actor] = await db!.dataSource.query<{ id: number }[]>(
      'SELECT id FROM workforce.account ORDER BY id LIMIT 1',
    );
    actorId = actor.id;
    await db!.dataSource
      .getRepository(Team)
      .insert([{ name: 'Demo ekip A' }, { name: 'Demo ekip B' }]);
  });
  afterEach(async () => {
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });

  const seed = (extra = {}) =>
    seedStaffDemo(
      db!.dataSource,
      { ...options, ...extra },
      DEFAULT_WORK_RULE_OPTIONS,
      now,
    );

  it('40 personeli ekiplerle, 800 vardiyayı kurallara uygun ekler ve tekrarda çoğaltmaz', async () => {
    const result = await seed();
    expect(result).toMatchObject({
      createdPeople: 40,
      reusedPeople: 0,
      insertedShifts: 800,
      deletedShifts: 0,
      skippedOverlap: 0,
      skippedRules: 0,
      fromDate: '2026-11-23',
      toDate: '2026-12-20',
    });
    const [teams] = await db!.dataSource.query(
      'SELECT count(DISTINCT team_id)::int AS count FROM workforce.workforce_user',
    );
    expect(teams.count).toBe(2);
    const shifts = await db!.dataSource.query<RuleShift[]>(
      'SELECT workforce_user_id AS "workforceUserId",start_at AS "startAt",end_at AS "endAt" FROM workforce.shift',
    );
    expect(checkWorkRules([], shifts, DEFAULT_WORK_RULE_OPTIONS)).toEqual([]);
    expect(await seed()).toMatchObject({
      createdPeople: 0,
      reusedPeople: 40,
      insertedShifts: 0,
      skippedOverlap: 800,
    });
    expect(await db!.dataSource.getRepository(WorkforceUser).count()).toBe(40);
    expect(await db!.dataSource.getRepository(Shift).count()).toBe(800);
  });

  it('reset manuel kişiyi, manuel vardiyaları ve mevcut demo personelin düzenlemelerini korur', async () => {
    await seed({ count: 2 });
    const people = db!.dataSource.getRepository(WorkforceUser);
    const demo = await people.findOneByOrFail({
      registrationNumber: 'DEMO-P-00001',
    });
    await people.update(demo.id, { firstName: 'Düzenlenmiş ad', teamId: null });
    const manualResult = await people.insert({
      firstName: 'Elle',
      lastName: 'Girilen',
      registrationNumber: 'MANUAL-123',
    });
    const manualId = manualResult.identifiers[0].id as number;
    const shifts = db!.dataSource.getRepository(Shift);
    const manual = await shifts.save([
      shifts.create({
        workforceUserId: demo.id,
        startAt: new Date('2026-12-03T06:00:00Z'),
        endAt: new Date('2026-12-03T14:00:00Z'),
        note: 'Elle atanan vardiya',
        createdById: actorId,
      }),
      // Demo notu bile olsa demo olmayan kişiye ait vardiya silinmez.
      shifts.create({
        workforceUserId: manualId,
        startAt: new Date('2026-12-03T06:00:00Z'),
        endAt: new Date('2026-12-03T14:00:00Z'),
        note: STAFF_DEMO_NOTE,
        createdById: actorId,
      }),
    ]);
    const before = await people.find({ order: { id: 'ASC' } });
    const result = await seed({ count: 2, reset: true });
    expect(result).toMatchObject({
      createdPeople: 0,
      reusedPeople: 2,
      deletedShifts: 40,
      insertedShifts: 39,
      skippedOverlap: 1,
    });
    expect(await people.find({ order: { id: 'ASC' } })).toEqual(before);
    for (const shift of manual)
      expect(await shifts.findOneByOrFail({ id: shift.id })).toEqual(shift);
  });

  it('pasif personeli yeniden aktifleştirmez ve yeni vardiya atamaz', async () => {
    await seed({ count: 2 });
    const people = db!.dataSource.getRepository(WorkforceUser);
    const person = await people.findOneByOrFail({
      registrationNumber: 'DEMO-P-00001',
    });
    await people.update(person.id, { isActive: false });
    expect(await seed({ count: 2, reset: true })).toMatchObject({
      inactivePeople: 1,
      insertedShifts: 20,
      deletedShifts: 40,
    });
    expect((await people.findOneByOrFail({ id: person.id })).isActive).toBe(
      false,
    );
  });

  it('vardiya INSERT başarısızsa yeni personel dahil bütün işlemi geri alır', async () => {
    await seed({ count: 2 });
    const peopleBefore = await db!.dataSource
      .getRepository(WorkforceUser)
      .find({ order: { id: 'ASC' } });
    const shiftsBefore = await db!.dataSource
      .getRepository(Shift)
      .find({ order: { id: 'ASC' } });
    await db!.dataSource.query(
      `ALTER TABLE workforce.shift ADD CONSTRAINT test_staff_seed_failure CHECK (note IS DISTINCT FROM '${STAFF_DEMO_NOTE}') NOT VALID`,
    );
    try {
      await expect(seed({ count: 3, reset: true })).rejects.toThrow();
      expect(
        await db!.dataSource
          .getRepository(WorkforceUser)
          .find({ order: { id: 'ASC' } }),
      ).toEqual(peopleBefore);
      expect(
        await db!.dataSource
          .getRepository(Shift)
          .find({ order: { id: 'ASC' } }),
      ).toEqual(shiftsBefore);
    } finally {
      await db!.dataSource.query(
        'ALTER TABLE workforce.shift DROP CONSTRAINT test_staff_seed_failure',
      );
    }
  });

  it('aktif ekip yoksa veri yazmadan anlaşılır hata verir', async () => {
    await db!.dataSource
      .getRepository(Team)
      .createQueryBuilder()
      .update()
      .set({ isActive: false })
      .execute();
    await expect(seed()).rejects.toThrow('aktif ekip');
    expect(await db!.dataSource.getRepository(WorkforceUser).count()).toBe(0);
  });
});
