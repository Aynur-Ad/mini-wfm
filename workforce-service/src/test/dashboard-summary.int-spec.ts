import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { DashboardService } from '../dashboard/dashboard.service.js';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
let db: PostgresTestDatabase | undefined;
beforeAll(async () => {
  db = await startPostgresTestDatabase();
});
afterEach(async () => {
  await db?.clean();
});
afterAll(async () => {
  await db?.stop();
});
it('plan: açık 3, geciken 2, bugün tamamlanan 1; 21:30 UTC bugüne aittir ve 7 gün sıfırlar dahil gelir', async () => {
  const source = db!.dataSource,
    now = new Date('2026-12-15T11:00:00Z');
  const [team] = await source.query(
    "INSERT INTO workforce.team(name,is_active) VALUES ('Batı',true) RETURNING id",
  );
  const states = [
    'OPEN',
    'ASSIGNED',
    'IN_PROGRESS',
    'COMPLETED',
    'COMPLETED',
    'CANCELLED',
  ];
  let todayId = 0;
  for (let i = 0; i < states.length; i++) {
    const [row] = await source.query(
      `INSERT INTO workforce.work_order(code,title,status,priority,due_at,created_by_id,team_id,created_at) VALUES ($1,'Test',$2,'MEDIUM',$3,1,$4,'2026-12-10T10:00:00Z') RETURNING id`,
      [
        `IE-2026-0000${i + 1}`,
        states[i],
        i === 0 ? '2026-12-16T07:00:00Z' : '2026-12-14T07:00:00Z',
        team.id,
      ],
    );
    if (i === 3) todayId = row.id;
    if (i === 3 || i === 4)
      await source.query(
        "INSERT INTO workforce.work_order_status_history(work_order_id,to_status,changed_by_id,changed_at) VALUES ($1,'COMPLETED',1,$2)",
        [row.id, i === 3 ? '2026-12-14T21:30:00Z' : '2026-12-14T20:50:00Z'],
      );
  }
  const users = await source.getRepository(WorkforceUser).save([
    { firstName: 'Ayşe', lastName: 'Test', registrationNumber: 'SUM-1' },
    { firstName: 'Ali', lastName: 'Test', registrationNumber: 'SUM-2' },
  ]);
  await source.query(
    "INSERT INTO workforce.shift(workforce_user_id,start_at,end_at,created_by_id) VALUES ($1,'2026-12-14T20:00:00Z','2026-12-15T02:00:00Z',1),($1,'2026-12-15T10:00:00Z','2026-12-15T16:00:00Z',1)",
    [users[0].id],
  );
  const result = await new DashboardService(source).buildSummary(now);
  expect(result).toMatchObject({
    openWorkOrders: 3,
    overdueWorkOrders: 2,
    completedToday: 1,
    staffOnShiftToday: { count: 1, totalActive: 2 },
    pendingLeaves: 0,
    onLeaveToday: 0,
  });
  expect(result.last7Days.map((day) => day.date)).toEqual([
    '2026-12-09',
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
    '2026-12-13',
    '2026-12-14',
    '2026-12-15',
  ]);
  expect(result.last7Days[0]).toMatchObject({ opened: 0, completed: 0 });
  expect(result.last7Days[6].completed).toBe(1);
  expect(result.byTeam[0]).toMatchObject({
    openWorkOrders: 3,
    overdueWorkOrders: 2,
  });
  expect(todayId).toBeGreaterThan(0);
});
it('boş veride yedi sıfır gün; aktif boş ekip listelenir ve pasif ekip listelenmez', async () => {
  const source = db!.dataSource;
  await source.query(
    "INSERT INTO workforce.team(name,is_active) VALUES ('Aktif',true),('Pasif',false)",
  );
  const result = await new DashboardService(source).buildSummary(
    new Date('2026-12-15T11:00:00Z'),
  );
  expect(result.last7Days).toHaveLength(7);
  expect(
    result.last7Days.every((day) => day.opened === 0 && day.completed === 0),
  ).toBe(true);
  expect(result.byTeam).toEqual([
    expect.objectContaining({
      teamName: 'Aktif',
      openWorkOrders: 0,
      overdueWorkOrders: 0,
    }),
  ]);
});
it('acil ve atanmamış sayaçları yalnızca açık işleri kapsar', async () => {
  const source = db!.dataSource;
  await source.query(`INSERT INTO workforce.work_order(code,title,status,priority,due_at,created_by_id) VALUES
    ('IE-2026-00001','A','OPEN','URGENT',now(),1),
    ('IE-2026-00002','B','OPEN','HIGH',now(),1),
    ('IE-2026-00003','C','CANCELLED','URGENT',now(),1)`);
  expect(await new DashboardService(source).buildSummary()).toMatchObject({
    openWorkOrders: 2,
    urgentOpenWorkOrders: 1,
    unassignedOpenWorkOrders: 2,
  });
});
