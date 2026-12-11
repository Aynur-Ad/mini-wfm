import type { MigrationInterface, QueryRunner } from 'typeorm';

const names = [
  ['work_order_reasons', 'reason_code'],
  ['work_order_causes', 'cause_code'],
  ['work_order_root_causes', 'root_cause_code'],
  ['work_order_resolutions', 'solution_code'],
] as const;

export class RenameCatalogCodeTables1796745600000 implements MigrationInterface {
  name = 'RenameCatalogCodeTables1796745600000';

  private async rename(q: QueryRunner, reverse: boolean): Promise<void> {
    const pairs = names.map(([oldName, newName]) =>
      reverse ? [newName, oldName] : [oldName, newName],
    );
    await q.query(
      `LOCK TABLE ${pairs.map(([from]) => `workforce.${from}`).join(', ')} IN ACCESS EXCLUSIVE MODE`,
    );
    for (const [from, to] of pairs) {
      // PostgreSQL preserves row IDs, foreign-key targets and identity ownership on a table rename.
      const [identity]: { sequence: string | null }[] = await q.query(
        `SELECT pg_get_serial_sequence($1, 'id') AS sequence`,
        [`workforce.${from}`],
      );
      if (!identity?.sequence)
        throw new Error(`${from}: identity sequence bulunamadı`);
      await q.query(`ALTER TABLE workforce.${from} RENAME TO ${to}`);
      for (const [prefix, suffix] of [
        ['PK', ''],
        ['UQ', '_code'],
        ['CHK', '_code'],
        ['CHK', '_name'],
        ['CHK', '_mapping_normalized'],
      ]) {
        await q.query(
          `ALTER TABLE workforce.${to} RENAME CONSTRAINT "${prefix}_${from}${suffix}" TO "${prefix}_${to}${suffix}"`,
        );
      }
      await q.query(
        `ALTER INDEX workforce."UQ_${from}_active_mapping_code" RENAME TO "UQ_${to}_active_mapping_code"`,
      );
      await q.query(
        `ALTER TRIGGER "TRG_${from}_audit" ON workforce.${to} RENAME TO "TRG_${to}_audit"`,
      );
      // The previous migration generated identities as numeric_id, then renamed the column to id.
      const sequenceName = reverse ? `${to}_numeric_id_seq` : `${to}_id_seq`;
      const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
      // regclass output is parsed by PostgreSQL, never concatenated into SQL as an identifier.
      const [sequence]: { schema: string; name: string }[] = await q.query(
        `SELECT n.nspname AS schema,c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.oid=$1::regclass`,
        [identity.sequence],
      );
      if (!sequence) throw new Error(`${from}: identity sequence bulunamadı`);
      await q.query(
        `ALTER SEQUENCE ${quote(sequence.schema)}.${quote(sequence.name)} RENAME TO ${quote(sequenceName)}`,
      );
    }
  }

  async up(q: QueryRunner): Promise<void> {
    await this.rename(q, false);
  }

  async down(q: QueryRunner): Promise<void> {
    await this.rename(q, true);
  }
}
