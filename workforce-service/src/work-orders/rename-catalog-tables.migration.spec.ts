import { describe, expect, it, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { RenameCatalogCodeTables1796745600000 } from '../migrations/1796745600000-RenameCatalogCodeTables.js';

const pairs = [
  ['work_order_reasons', 'reason_code'],
  ['work_order_causes', 'cause_code'],
  ['work_order_root_causes', 'root_cause_code'],
  ['work_order_resolutions', 'solution_code'],
];

function runner() {
  const query = vi.fn(async (sql: string, args?: string[]) => {
    if (sql.includes('pg_get_serial_sequence'))
      return [{ sequence: `${args![0]}_existing_seq` }];
    if (sql.includes('FROM pg_class'))
      return [{ schema: 'workforce', name: args![0].split('.')[1] }];
    return [];
  });
  return { query, value: { query } as unknown as QueryRunner };
}

describe('Katalog tablo adları migration', () => {
  it('dört tabloyu ve bağımlı nesne adlarını verileri yeniden yazmadan değiştirir', async () => {
    const q = runner();
    await new RenameCatalogCodeTables1796745600000().up(q.value);
    const sql = q.query.mock.calls.map(([statement]) => statement).join('\n');
    for (const [from, to] of pairs) {
      expect(sql).toContain(`ALTER TABLE workforce.${from} RENAME TO ${to}`);
      expect(sql).toContain(`RENAME CONSTRAINT "PK_${from}" TO "PK_${to}"`);
      expect(sql).toContain(`RENAME TO "UQ_${to}_active_mapping_code"`);
      expect(sql).toContain(`RENAME TO "TRG_${to}_audit"`);
      expect(sql).toContain(`RENAME TO "${to}_id_seq"`);
    }
    expect(sql).not.toMatch(/DROP|TRUNCATE|DELETE|INSERT|UPDATE|RESTART/);
  });
  it('eski migrationların geri alınabilmesi için adları geri yükler', async () => {
    const q = runner();
    await new RenameCatalogCodeTables1796745600000().down(q.value);
    const sql = q.query.mock.calls.map(([statement]) => statement).join('\n');
    for (const [oldName, newName] of pairs) {
      expect(sql).toContain(
        `ALTER TABLE workforce.${newName} RENAME TO ${oldName}`,
      );
      expect(sql).toContain(`RENAME TO "${oldName}_numeric_id_seq"`);
      expect(sql).toContain(`RENAME TO "TRG_${oldName}_audit"`);
    }
  });
});
