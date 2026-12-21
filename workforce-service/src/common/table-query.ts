import { RpcException } from '@nestjs/microservices';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

function invalid(): never {
  throw new RpcException({
    statusCode: 400,
    message: 'Geçersiz tablo filtresi veya sıralama',
  });
}

export function likeTerm(text: string) {
  return '%' + text.trim().replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

// Only the server supplies column expressions. User values are bound parameters.
export class TableQuery<T extends ObjectLiteral> {
  private readonly args: Record<string, unknown>;

  constructor(
    private readonly query: SelectQueryBuilder<T>,
    raw: string,
  ) {
    if (typeof raw !== 'string' || raw.length > 6000) invalid();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      invalid();
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      invalid();
    this.args = parsed as Record<string, unknown>;
  }

  private take(key: string) {
    const value = this.args[key];
    delete this.args[key];
    return value;
  }

  text(key: string, column: string) {
    const value = this.take(key);
    if (value === undefined) return;
    if (typeof value !== 'string') invalid();
    if (value.trim())
      this.query.andWhere(column + ' ILIKE :' + key, {
        [key]: likeTerm(value),
      });
  }

  choices(key: string, column: string, allowed?: readonly string[]) {
    const values = this.take(key);
    if (values === undefined) return;
    if (
      !Array.isArray(values) ||
      values.some(
        (v: unknown) =>
          typeof v !== 'string' || (allowed && !allowed.includes(v)),
      )
    )
      invalid();
    if (!values.length) this.query.andWhere('FALSE');
    else
      this.query.andWhere(column + ' IN (:...' + key + ')', { [key]: values });
  }

  teams(column: string) {
    const ids = this.take('teams');
    if (ids === undefined) return;
    if (
      !Array.isArray(ids) ||
      ids.some(
        (id: unknown) =>
          typeof id !== 'string' ||
          (id !== 'none' && !/^[1-9]\d{0,9}$/.test(id)),
      )
    )
      invalid();
    const numbers = ids.filter((id) => id !== 'none').map(Number);
    if (numbers.some((n) => n > 2147483647)) invalid();
    const parts = [];
    if (numbers.length) parts.push(column + ' IN (:...tableTeams)');
    if (ids.includes('none')) parts.push(column + ' IS NULL');
    this.query.andWhere(
      parts.length ? '(' + parts.join(' OR ') + ')' : 'FALSE',
      { tableTeams: numbers },
    );
  }

  day(key: string) {
    const value = this.take(key);
    if (value === undefined) return;
    if (
      typeof value !== 'string' ||
      !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      invalid();
    return value;
  }

  dates(column: string) {
    const from = this.day('from'),
      to = this.day('to');
    if (from)
      this.query.andWhere(
        column +
          " >= (:tableFrom::date::timestamp AT TIME ZONE 'Europe/Istanbul')",
        { tableFrom: from },
      );
    if (to)
      this.query.andWhere(
        column +
          " < ((:tableTo::date + 1)::timestamp AT TIME ZONE 'Europe/Istanbul')",
        { tableTo: to },
      );
  }

  range(column: string) {
    for (const key of ['min', 'max']) {
      const value = this.take(key);
      if (value === undefined) continue;
      if (typeof value !== 'number' || !Number.isFinite(value)) invalid();
      this.query.andWhere(column + (key === 'min' ? ' >= :min' : ' <= :max'), {
        [key]: value,
      });
    }
  }

  finish(
    columns: Record<string, string>,
    fallback: string,
    defaultDirection = 'desc',
  ) {
    const sort = this.take('sort') ?? fallback;
    const direction = this.take('direction') ?? defaultDirection;
    if (
      Object.keys(this.args).length ||
      typeof sort !== 'string' ||
      !Object.hasOwn(columns, sort) ||
      (direction !== 'asc' && direction !== 'desc')
    )
      invalid();
    return {
      column: columns[sort],
      direction: direction === 'asc' ? ('ASC' as const) : ('DESC' as const),
    };
  }
}
