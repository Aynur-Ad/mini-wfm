import {
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { LeavesService } from '../leaves/leaves.service.js';
import { LeaveGuard } from '../leaves/leave-guard.js';
import type { AccountEventsPublisher } from '../leaves/account-events.publisher.js';
import { ShiftsService } from '../shifts/shifts.service.js';
import { ShiftPlanningService } from '../shifts/shift-planning.service.js';
import { Shift } from '../shifts/entities/shift.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { DEFAULT_WORK_RULE_OPTIONS } from '../config/work-rules.config.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
describe('MWFM-64 gerçek PostgreSQL', () => {
  let db: PostgresTestDatabase;
  let service: LeavesService;
  let shifts: ShiftsService;
  let planning: ShiftPlanningService;
  let personId: number;
  let teamId: number;
  const events = { publish: vi.fn(async () => {}) };
  const actor = { id: 1, username: 'admin', role: AccountRole.ADMIN };
  const run = <T>(fn: () => T) =>
    requestContext.run({ actor, correlationId: 'leave-int' }, fn);
  const create = (a: string, b = a) =>
    run(() =>
      service.create({
        workforceUserId: personId,
        type: 'ANNUAL',
        startDate: a,
        endDate: b,
      }),
    );
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    service = new LeavesService(
      db.dataSource,
      events as unknown as AccountEventsPublisher,
    );
    shifts = new ShiftsService(
      db.dataSource.getRepository(Shift),
      DEFAULT_WORK_RULE_OPTIONS,
      new LeaveGuard(),
    );
    planning = new ShiftPlanningService(
      db.dataSource.getRepository(Shift),
      DEFAULT_WORK_RULE_OPTIONS,
      new LeaveGuard(),
    );
  });
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-01T10:00:00Z'));
    teamId = (
      await db.dataSource.getRepository(Team).save({ name: 'Saha Ekibi 1' })
    ).id;
    personId = (
      await db.dataSource.getRepository(WorkforceUser).save({
        firstName: 'Ayşe',
        lastName: 'Yılmaz',
        registrationNumber: 'LEAVE-TEST',
        teamId,
      })
    ).id;
  });
  afterEach(async () => {
    vi.useRealTimers();
    await db?.clean();
    events.publish.mockClear();
  });
  afterAll(async () => {
    await db?.stop();
  });
  it.each([
    ['2026-10-26', '2026-10-30', 3.5],
    ['2026-10-30', '2026-11-02', 2],
    ['2026-12-15', '2026-12-15', 1],
  ])('iş günü %s', (a, b, count) =>
    expect(create(a as string, b as string)).resolves.toMatchObject({
      workdays: count,
    }),
  );
  it.each([
    ['2026-10-31', '2026-11-01'],
    ['2026-12-15', '2026-12-14'],
  ])('400 aralık %s', (a, b) =>
    expect(create(a, b)).rejects.toMatchObject({ error: { statusCode: 400 } }),
  );
  it('sınır dahil çakışma; reddedilen talep engel değil', async () => {
    const old = await create('2026-12-14', '2026-12-18');
    await run(() => service.decide(old.id, 'approve'));
    const rejected = await create('2026-12-21', '2026-12-22');
    await run(() => service.decide(rejected.id, 'reject', 'Uygun değil'));
    await expect(create('2026-12-18', '2026-12-22')).rejects.toMatchObject({
      error: { statusCode: 409 },
    });
    expect(await create('2026-12-21', '2026-12-22')).toMatchObject({
      workdays: 2,
    });
  });
  it('29 Aralık vardiyası 28–30 onayını engeller', async () => {
    const leave = await create('2026-12-28', '2026-12-30');
    await run(() =>
      shifts.create({
        workforceUserId: personId,
        startAt: '2026-12-29T05:00:00Z',
        endAt: '2026-12-29T13:00:00Z',
      }),
    );
    await expect(
      run(() => service.decide(leave.id, 'approve')),
    ).rejects.toMatchObject({
      error: {
        statusCode: 409,
        message:
          'Bu tarihlerde personelin vardiyası var: 29.12.2026 08:00–16:00',
      },
    });
  });
  it('tekli, toplu, gece vardiyası engellenir; önceki gün kabul', async () => {
    const leave = await create('2026-12-14', '2026-12-18');
    await run(() => service.decide(leave.id, 'approve'));
    await expect(
      run(() =>
        shifts.create({
          workforceUserId: personId,
          startAt: '2026-12-17T05:00:00Z',
          endAt: '2026-12-17T13:00:00Z',
        }),
      ),
    ).rejects.toMatchObject({
      error: {
        statusCode: 409,
        message: 'Personel 17.12.2026 tarihinde izinli',
      },
    });
    await expect(
      run(() =>
        shifts.createForTeam(teamId, {
          teamId,
          startAt: '2026-12-17T05:00:00Z',
          endAt: '2026-12-17T13:00:00Z',
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    await expect(
      run(() =>
        shifts.create({
          workforceUserId: personId,
          startAt: '2026-12-13T19:00:00Z',
          endAt: '2026-12-14T03:00:00Z',
        }),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    expect(
      await run(() =>
        shifts.create({
          workforceUserId: personId,
          startAt: '2026-12-13T11:00:00Z',
          endAt: '2026-12-13T19:00:00Z',
        }),
      ),
    ).toHaveProperty('id');
  });
  it('rotasyon izinli personeli seçmez', async () => {
    const leave = await create('2026-12-14');
    await run(() => service.decide(leave.id, 'approve'));
    const plan = await run(() =>
      planning.rotation(teamId, {
        startDate: '2026-12-14',
        days: 1,
        slots: [
          {
            name: 'Gündüz',
            startTime: '08:00',
            endTime: '16:00',
            requiredCount: 1,
          },
        ],
        apply: false,
      }),
    );
    expect(plan.assignments).toHaveLength(0);
    expect(plan.unfilled[0].reasonCodes).toContain('LEAVE');
  });
  it('iki eşzamanlı onaydan yalnız biri kazanır', async () => {
    const leave = await create('2026-12-28');
    const results = await Promise.allSettled([
      run(() => service.decide(leave.id, 'approve')),
      run(() => service.decide(leave.id, 'approve')),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });
});
