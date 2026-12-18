import { it, vi, expect } from 'vitest';
import type { Repository } from 'typeorm';
import { Team } from './entities/team.entity.js';
import { TeamsService } from './teams.service.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { WorkforceUsersService } from '../workforce_users/workforce_users.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';

function fixture() {
  const person = { id: 5, teamId: 1, isActive: true };
  const team = { id: 1, name: 'Saha', isActive: true };
  const rows = [
    { id: 5, teamId: null as number | null, isActive: true },
    { id: 6, teamId: null as number | null, isActive: true },
  ];
  const builder = {
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    setLock: vi.fn().mockReturnThis(),
    getMany: vi.fn().mockResolvedValue(rows),
  };
  const orders = { existsBy: vi.fn().mockResolvedValue(true) };
  const manager = {
    transaction: vi.fn(
      (fn: (m: unknown) => Promise<unknown>): Promise<unknown> => fn(manager),
    ),
    getRepository: (type: unknown): unknown =>
      type === Team
        ? teams
        : type === WorkforceUser
          ? people
          : type === WorkOrder
            ? orders
            : { existsBy: async () => false },
  };
  const teams = {
    manager,
    findOne: vi.fn().mockResolvedValue(team),
    create: vi.fn().mockReturnValue(team),
    save: vi.fn().mockResolvedValue(team),
  };
  const people = {
    manager,
    findOne: vi.fn().mockResolvedValue(person),
    save: vi.fn().mockResolvedValue(person),
    remove: vi.fn(),
    existsBy: vi.fn().mockResolvedValue(false),
    createQueryBuilder: () => builder,
  };
  return {
    teams,
    people,
    orders,
    rows,
    person,
    teamService: new TeamsService(teams as unknown as Repository<Team>),
    users: new WorkforceUsersService(
      people as unknown as Repository<WorkforceUser>,
    ),
  };
}
it('ekibi ve üyeleri aynı işlemde kaydeder', async () => {
  const s = fixture();
  s.teams.findOne.mockResolvedValue(null);
  await s.teamService.create({ name: 'Saha', memberIds: [5, 6] });
  expect(s.teams.manager.transaction).toHaveBeenCalledOnce();
  expect(s.people.save).toHaveBeenCalledWith([
    expect.objectContaining({ id: 5, teamId: 1 }),
    expect.objectContaining({ id: 6, teamId: 1 }),
  ]);
});
it.each(['missing', 'inactive', 'assigned'])(
  'uygun olmayan personel için ekip kaydetmez: %s',
  async (reason) => {
    const s = fixture();
    s.teams.findOne.mockResolvedValue(null);
    if (reason === 'missing') s.rows.pop();
    if (reason === 'assigned') s.rows[1].teamId = 3;
    if (reason === 'inactive') s.rows[1].isActive = false;
    await expect(
      s.teamService.create({ name: 'Saha', memberIds: [5, 6] }),
    ).rejects.toMatchObject({ error: { statusCode: 409 } });
    expect(s.teams.save).not.toHaveBeenCalled();
    expect(s.people.save).not.toHaveBeenCalled();
  },
);
it.each(['membership', 'deactivation', 'deletion'])(
  'açık iş varken son aktif üyeyi korur: %s',
  async (action) => {
    const s = fixture();
    const result =
      action === 'membership'
        ? s.teamService.removeMember(1, 5)
        : action === 'deactivation'
          ? s.users.update(5, { id: 5, isActive: false })
          : s.users.remove(5);
    await expect(result).rejects.toMatchObject({
      error: { statusCode: 409, message: expect.stringContaining('son aktif') },
    });
    expect(s.people.save).not.toHaveBeenCalled();
    expect(s.people.remove).not.toHaveBeenCalled();
  },
);
it('başka aktif üye varsa çıkarılabilir', async () => {
  const s = fixture();
  s.people.existsBy.mockResolvedValue(true);
  expect((await s.teamService.removeMember(1, 5)).teamId).toBeNull();
});
it('açık iş yoksa son üye pasife alınabilir', async () => {
  const s = fixture();
  s.orders.existsBy.mockResolvedValue(false);
  expect((await s.users.update(5, { id: 5, isActive: false })).isActive).toBe(
    false,
  );
});
it('kilit beklerken ekip değişmişse işlemi durdurur', async () => {
  const s = fixture();
  s.people.findOne.mockResolvedValueOnce({ ...s.person, teamId: 8 });
  await expect(s.users.remove(5)).rejects.toMatchObject({
    error: { statusCode: 409, message: expect.stringContaining('değişti') },
  });
  expect(s.people.remove).not.toHaveBeenCalled();
});
