import { bad } from './rules.js';
import { likeTerm } from '../common/table-query.js';

type Column = [string, 'text' | 'choices' | 'number' | 'date'];
const base: Record<string, Column> = {
  code: ['code', 'text'],
  name: ['name', 'text'],
  active: ['active::text', 'choices'],
};
const columns: Record<string, Record<string, Column>> = {
  warehouses: { ...base, kind: ['type::text', 'choices'] },
  materials: {
    ...base,
    kind: ["unit::text || CASE WHEN is_kit THEN '-KIT' ELSE '' END", 'choices'],
  },
  stock: {
    material: ["concat(m.code,' · ',m.name)", 'text'],
    quantity: ['s.quantity', 'number'],
    unit: ['m.unit::text', 'choices'],
    availability: ['(s.quantity>0)::text', 'choices'],
  },
  movements: {
    createdAt: ['s.created_at', 'date'],
    type: ['s.type::text', 'choices'],
    material: ['m.code', 'text'],
    source: ['w.code', 'text'],
    target: ['v.code', 'text'],
    quantity: ['s.quantity', 'number'],
    actor: ['a.username', 'text'],
    order: ['s.work_order_id::text', 'text'],
    note: ['s.note', 'text'],
  },
};
function invalid(): never {
  return bad(400, 'Geçersiz envanter sütun filtresi');
}
function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) invalid();
  return v as Record<string, unknown>;
}
export function inventoryColumns(
  kind: 'warehouses' | 'materials' | 'stock' | 'movements',
  raw: string | undefined,
  initial: unknown[],
  fallback: string,
  tie: string,
) {
  const args = [...initial];
  const bind = (value: unknown) => '$' + args.push(value);
  const rules = columns[kind];
  const field = (key: string) =>
    Object.hasOwn(rules, key) ? rules[key] : invalid();
  const conditions: string[] = [];
  let order = fallback;
  if (raw !== undefined) {
    if (typeof raw !== 'string' || raw.length > 6000) invalid();
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      invalid();
    }
    const input = object(parsed);
    if (Object.keys(input).some((k) => k !== 'filters' && k !== 'sort'))
      invalid();
    if (input.sort !== undefined) {
      const { key, direction } = object(input.sort);
      if (
        typeof key !== 'string' ||
        !['asc', 'desc'].includes(String(direction)) ||
        typeof direction !== 'string'
      )
        invalid();
      const dir = direction === 'asc' ? 'ASC' : 'DESC';
      order = field(key)[0] + ' ' + dir + ' NULLS LAST, ' + tie + ' ' + dir;
    }
    for (const [key, value] of Object.entries(object(input.filters ?? {}))) {
      const [sql, type] = field(key);
      const f = object(value);
      for (const [op, v] of Object.entries(f)) {
        if (type === 'text' && op === 'text' && typeof v === 'string') {
          if (v.trim()) conditions.push(sql + ' ILIKE ' + bind(likeTerm(v)));
        } else if (
          type === 'choices' &&
          op === 'values' &&
          Array.isArray(v) &&
          v.every((x) => typeof x === 'string')
        ) {
          conditions.push('(' + sql + ') = ANY(' + bind(v) + '::text[])');
        } else if (
          type === 'number' &&
          (op === 'min' || op === 'max') &&
          typeof v === 'number' &&
          Number.isFinite(v)
        ) {
          conditions.push(sql + (op === 'min' ? ' >= ' : ' <= ') + bind(v));
        } else if (
          type === 'date' &&
          (op === 'from' || op === 'to') &&
          typeof v === 'string' &&
          /^[1-9]\d{3}-\d{2}-\d{2}$/.test(v) &&
          Number.isFinite(Date.parse(v)) &&
          new Date(v).toISOString().slice(0, 10) === v
        ) {
          conditions.push(
            sql +
              (op === 'from' ? ' >= ' : ' < ') +
              '((' +
              bind(v) +
              '::date' +
              (op === 'to' ? '+1' : '') +
              ")::timestamp AT TIME ZONE 'Europe/Istanbul')",
          );
        } else invalid();
      }
    }
  }
  return {
    args,
    extra: conditions.map((c) => ' AND (' + c + ')').join(''),
    order,
    paging: 'LIMIT $' + (args.length + 1) + ' OFFSET $' + (args.length + 2),
  };
}
