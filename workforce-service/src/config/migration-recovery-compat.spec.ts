import { describe, expect, it } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { AddWorkOrderFaultCodes1796122525991 } from '../migrations/1796122525991-AddWorkOrderFaultCodes.js';
import { RestoreAccountColumnsAfterFaultCodes1796122979984 } from '../migrations/1796122979984-RestoreAccountColumnsAfterFaultCodes.js';

const recovery = [
  'recovery_email',
  'password_reset_hash',
  'password_reset_expires_at',
  'session_version',
  'recovery_phone',
  'phone_verified_at',
  'phone_code_hash',
  'phone_code_expires_at',
  'phone_code_attempts',
  'password_reset_channel',
];
const core = [
  'id',
  'username',
  'password_hash',
  'role',
  'is_active',
  'created_at',
  'updated_at',
];
const fault = [
  'reason_code',
  'cause_code',
  'root_cause_code',
  'resolution_code',
];
// A stateful DDL test double reproduces PostgreSQL's missing/duplicate column
// failures. This is a focused regression test, not a PostgreSQL integration test.
function database(legacy = false) {
  const tables: Record<string, Set<string>> = {
    account: new Set([...core, ...(legacy ? recovery : [])]),
    work_order: new Set(['id', 'title']),
  };
  const statements: string[] = [];
  const query = async (sql: string) => {
    statements.push(sql);
    const match =
      /^ALTER TABLE "workforce"\."(account|work_order)" (ADD|DROP)(?: COLUMN)? (IF (?:NOT )?EXISTS )?"([^"]+)"/.exec(
        sql,
      );
    if (!match) return [];
    const [, table, action, conditional, column] = match;
    const columns = tables[table];
    if (action === 'DROP') {
      if (!columns.has(column) && !conditional)
        throw new Error(`column "${column}" does not exist`);
      columns.delete(column);
    } else {
      if (columns.has(column) && !conditional)
        throw new Error(`column "${column}" already exists`);
      columns.add(column);
    }
    return [];
  };
  return { tables, statements, runner: { query } as unknown as QueryRunner };
}
describe('Kurtarma sütunlarının migration geçmişiyle uyumluluğu', () => {
  const add = new AddWorkOrderFaultCodes1796122525991();
  const restore = new RestoreAccountColumnsAfterFaultCodes1796122979984();
  it('kayıtlı migration kimliklerini korur', () => {
    expect(add.name).toBe('AddWorkOrderFaultCodes1796122525991');
    expect(restore.name).toBe(
      'RestoreAccountColumnsAfterFaultCodes1796122979984',
    );
  });
  it.each([false, true])(
    'başlangıçta eski kurtarma sütunları var=%s iken zincir çalışır',
    async (legacy) => {
      const db = database(legacy);
      await add.up(db.runner);
      await restore.up(db.runner);
      expect([...db.tables.account].sort()).toEqual(
        [...core, ...recovery].sort(),
      );
      expect(fault.every((column) => db.tables.work_order.has(column))).toBe(
        true,
      );
      expect(core.every((column) => db.tables.account.has(column))).toBe(true);
    },
  );
  it('geri alma ve tekrar uygulama eksik/tekrarlı sütun hatasına düşmez', async () => {
    const db = database();
    await add.up(db.runner);
    await restore.up(db.runner);
    await restore.down(db.runner);
    await add.down(db.runner);
    expect(fault.some((column) => db.tables.work_order.has(column))).toBe(
      false,
    );
    await add.up(db.runner);
    await restore.up(db.runner);
    expect(fault.every((column) => db.tables.work_order.has(column))).toBe(
      true,
    );
    expect(core.every((column) => db.tables.account.has(column))).toBe(true);
  });
  it('sonradan üretilecek temizlik yalnızca kullanılmayan alanları kaldırabilir', async () => {
    const db = database();
    await add.up(db.runner);
    await restore.up(db.runner);
    for (const column of recovery)
      await db.runner.query(
        `ALTER TABLE "workforce"."account" DROP COLUMN "${column}"`,
      );
    expect([...db.tables.account].sort()).toEqual([...core].sort());
    expect(fault.every((column) => db.tables.work_order.has(column))).toBe(
      true,
    );
  });
});
