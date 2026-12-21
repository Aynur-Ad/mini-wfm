import type { Repository } from 'typeorm';
import type { Team } from '../teams/entities/team.entity.js';
import type { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import type { QueryTeamsDto } from '../teams/dto/query-teams.dto.js';
import type { QueryWorkforceUsersDto } from '../workforce_users/dto/query-workforce_users.dto.js';
import { TableQuery, likeTerm } from './table-query.js';

export async function teamPage(repo: Repository<Team>, dto: QueryTeamsDto) {
  const { page = 1, limit = 10 } = dto;
  const count =
    '(SELECT COUNT(*)::int FROM workforce.workforce_user member WHERE member.team_id=t.id AND member.is_active)';
  const q = repo.createQueryBuilder('t').addSelect(count, 'active_members');
  if (dto.search?.trim())
    q.andWhere('(t.name ILIKE :term OR t.description ILIKE :term)', {
      term: likeTerm(dto.search),
    });
  if (dto.isActive !== undefined)
    q.andWhere('t.isActive = :active', { active: dto.isActive });
  if (dto.hasActiveMembers !== undefined)
    q.andWhere(count + (dto.hasActiveMembers ? ' > 0' : ' = 0'));
  const filter = new TableQuery(q, dto.table!);
  filter.choices(
    'staffing',
    "CASE WHEN NOT t.is_active THEN 'inactive' WHEN " +
      count +
      " > 0 THEN 'ready' ELSE 'empty' END",
    ['ready', 'empty', 'inactive'],
  );
  filter.choices('names', 't.name');
  filter.choices('activity', 't.is_active::text', ['true', 'false']);
  filter.text('description', 't.description');
  filter.dates('t.createdAt');
  filter.range(count);
  const sort = filter.finish(
    {
      name: 't.name',
      activeMembers: 'active_members',
      createdAt: 't.createdAt',
    },
    'createdAt',
  );
  const total = await q.clone().getCount();
  const { raw, entities } = await q
    .orderBy(sort.column, sort.direction)
    .addOrderBy('t.id', sort.direction)
    .offset((page - 1) * limit)
    .limit(limit)
    .getRawAndEntities<{ active_members: number }>();
  return {
    data: entities.map((row, i) =>
      Object.assign(row, { activeMembers: raw[i].active_members }),
    ),
    total,
    page,
    limit,
  };
}

export async function peoplePage(
  repo: Repository<WorkforceUser>,
  dto: QueryWorkforceUsersDto,
) {
  const { page = 1, limit = 10 } = dto;
  const q = repo
    .createQueryBuilder('p')
    .leftJoin('p.team', 'team')
    .addSelect(['team.id', 'team.name']);
  const fullName = "concat(p.first_name, ' ', p.last_name)";
  if (dto.search?.trim())
    q.andWhere(
      '(' +
        fullName +
        ' ILIKE :term OR p.registrationNumber ILIKE :term OR p.phone ILIKE :term)',
      { term: likeTerm(dto.search) },
    );
  if (dto.isActive !== undefined)
    q.andWhere('p.isActive = :active', { active: dto.isActive });
  const filter = new TableQuery(q, dto.table!);
  const day = filter.day('shiftDay');
  const planned = `EXISTS (SELECT 1 FROM workforce.shift s WHERE s.workforce_user_id=p.id
    AND s.start_at < ((:shiftDay::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul')
    AND s.end_at > (:shiftDay::date::timestamp AT TIME ZONE 'Europe/Istanbul'))`;
  q.addSelect(planned, 'planned').setParameter(
    'shiftDay',
    day ??
      new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }),
  );
  filter.choices(
    'shiftPlan',
    'CASE WHEN ' + planned + " THEN 'planned' ELSE 'unplanned' END",
    ['planned', 'unplanned'],
  );
  filter.choices('activity', 'p.is_active::text', ['true', 'false']);
  filter.text('fullName', fullName);
  filter.text('registration', 'p.registrationNumber');
  filter.text('phone', 'p.phone');
  filter.teams('p.teamId');
  filter.dates('p.createdAt');
  const sort = filter.finish(
    {
      registrationNumber: 'p.registrationNumber',
      fullName,
      team: 'team.name',
      createdAt: 'p.createdAt',
    },
    'createdAt',
  );
  const total = await q.clone().getCount();
  const { raw, entities } = await q
    .orderBy(sort.column, sort.direction)
    .addOrderBy('p.id', sort.direction)
    .offset((page - 1) * limit)
    .limit(limit)
    .getRawAndEntities<{ planned: boolean }>();
  return {
    data: entities.map((row, i) =>
      Object.assign(row, { planned: raw[i].planned }),
    ),
    total,
    page,
    limit,
  };
}
