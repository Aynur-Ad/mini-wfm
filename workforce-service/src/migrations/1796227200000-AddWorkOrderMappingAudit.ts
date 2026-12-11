import type { MigrationInterface, QueryRunner } from 'typeorm';
export class AddWorkOrderMappingAudit1796227200000 implements MigrationInterface {
  name = 'AddWorkOrderMappingAudit1796227200000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE FUNCTION workforce.stamp_work_order_code_update() RETURNS trigger AS $$
      BEGIN
        NEW.mapping_code := NULLIF(upper(btrim(NEW.mapping_code)), '');
        NEW.updated_at := clock_timestamp();
        NEW.updated_by := NULLIF(current_setting('ekipera.actor', true), '');
        RETURN NEW;
      END;
    $$ LANGUAGE plpgsql`);
    await q.query(`ALTER TABLE workforce.work_order_reasons
      ADD COLUMN mapping_code varchar(100),
      ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ADD COLUMN updated_by varchar(50)`);
    await q.query(
      `ALTER TABLE workforce.work_order_reasons ADD CONSTRAINT "CHK_work_order_reasons_mapping_normalized" CHECK (mapping_code IS NULL OR (mapping_code <> '' AND mapping_code=upper(btrim(mapping_code))))`,
    );
    await q.query(
      `CREATE UNIQUE INDEX "UQ_work_order_reasons_active_mapping_code" ON workforce.work_order_reasons (mapping_code) WHERE is_active = true AND mapping_code IS NOT NULL`,
    );
    await q.query(
      `CREATE TRIGGER "TRG_work_order_reasons_audit" BEFORE INSERT OR UPDATE ON workforce.work_order_reasons FOR EACH ROW EXECUTE FUNCTION workforce.stamp_work_order_code_update()`,
    );
    await q.query(`ALTER TABLE workforce.work_order_causes
      ADD COLUMN mapping_code varchar(100),
      ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ADD COLUMN updated_by varchar(50)`);
    await q.query(
      `ALTER TABLE workforce.work_order_causes ADD CONSTRAINT "CHK_work_order_causes_mapping_normalized" CHECK (mapping_code IS NULL OR (mapping_code <> '' AND mapping_code=upper(btrim(mapping_code))))`,
    );
    await q.query(
      `CREATE UNIQUE INDEX "UQ_work_order_causes_active_mapping_code" ON workforce.work_order_causes (mapping_code) WHERE is_active = true AND mapping_code IS NOT NULL`,
    );
    await q.query(
      `CREATE TRIGGER "TRG_work_order_causes_audit" BEFORE INSERT OR UPDATE ON workforce.work_order_causes FOR EACH ROW EXECUTE FUNCTION workforce.stamp_work_order_code_update()`,
    );
    await q.query(`ALTER TABLE workforce.work_order_root_causes
      ADD COLUMN mapping_code varchar(100),
      ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ADD COLUMN updated_by varchar(50)`);
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes ADD CONSTRAINT "CHK_work_order_root_causes_mapping_normalized" CHECK (mapping_code IS NULL OR (mapping_code <> '' AND mapping_code=upper(btrim(mapping_code))))`,
    );
    await q.query(
      `CREATE UNIQUE INDEX "UQ_work_order_root_causes_active_mapping_code" ON workforce.work_order_root_causes (mapping_code) WHERE is_active = true AND mapping_code IS NOT NULL`,
    );
    await q.query(
      `CREATE TRIGGER "TRG_work_order_root_causes_audit" BEFORE INSERT OR UPDATE ON workforce.work_order_root_causes FOR EACH ROW EXECUTE FUNCTION workforce.stamp_work_order_code_update()`,
    );
    await q.query(`ALTER TABLE workforce.work_order_resolutions
      ADD COLUMN mapping_code varchar(100),
      ADD COLUMN updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ADD COLUMN updated_by varchar(50)`);
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions ADD CONSTRAINT "CHK_work_order_resolutions_mapping_normalized" CHECK (mapping_code IS NULL OR (mapping_code <> '' AND mapping_code=upper(btrim(mapping_code))))`,
    );
    await q.query(
      `CREATE UNIQUE INDEX "UQ_work_order_resolutions_active_mapping_code" ON workforce.work_order_resolutions (mapping_code) WHERE is_active = true AND mapping_code IS NOT NULL`,
    );
    await q.query(
      `CREATE TRIGGER "TRG_work_order_resolutions_audit" BEFORE INSERT OR UPDATE ON workforce.work_order_resolutions FOR EACH ROW EXECUTE FUNCTION workforce.stamp_work_order_code_update()`,
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(
      `DROP TRIGGER "TRG_work_order_resolutions_audit" ON workforce.work_order_resolutions`,
    );
    await q.query(
      `DROP INDEX workforce."UQ_work_order_resolutions_active_mapping_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions DROP CONSTRAINT "CHK_work_order_resolutions_mapping_normalized", DROP COLUMN mapping_code, DROP COLUMN updated_at, DROP COLUMN updated_by`,
    );
    await q.query(
      `DROP TRIGGER "TRG_work_order_root_causes_audit" ON workforce.work_order_root_causes`,
    );
    await q.query(
      `DROP INDEX workforce."UQ_work_order_root_causes_active_mapping_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes DROP CONSTRAINT "CHK_work_order_root_causes_mapping_normalized", DROP COLUMN mapping_code, DROP COLUMN updated_at, DROP COLUMN updated_by`,
    );
    await q.query(
      `DROP TRIGGER "TRG_work_order_causes_audit" ON workforce.work_order_causes`,
    );
    await q.query(
      `DROP INDEX workforce."UQ_work_order_causes_active_mapping_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes DROP CONSTRAINT "CHK_work_order_causes_mapping_normalized", DROP COLUMN mapping_code, DROP COLUMN updated_at, DROP COLUMN updated_by`,
    );
    await q.query(
      `DROP TRIGGER "TRG_work_order_reasons_audit" ON workforce.work_order_reasons`,
    );
    await q.query(
      `DROP INDEX workforce."UQ_work_order_reasons_active_mapping_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons DROP CONSTRAINT "CHK_work_order_reasons_mapping_normalized", DROP COLUMN mapping_code, DROP COLUMN updated_at, DROP COLUMN updated_by`,
    );
    await q.query(`DROP FUNCTION workforce.stamp_work_order_code_update()`);
  }
}
