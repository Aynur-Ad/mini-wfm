import type { MigrationInterface, QueryRunner } from 'typeorm';
export class RenameWorkOrderCodeTables1796226000000 implements MigrationInterface {
  name = 'RenameWorkOrderCodeTables1796226000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE workforce.eki_reasons RENAME TO work_order_reasons`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "PK_eki_reasons" TO "PK_work_order_reasons"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "UQ_eki_reasons_code" TO "UQ_work_order_reasons_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "CHK_eki_reasons_code" TO "CHK_work_order_reasons_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "CHK_eki_reasons_name" TO "CHK_work_order_reasons_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.eki_causes RENAME TO work_order_causes`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "PK_eki_causes" TO "PK_work_order_causes"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "UQ_eki_causes_code" TO "UQ_work_order_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "CHK_eki_causes_code" TO "CHK_work_order_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "CHK_eki_causes_name" TO "CHK_work_order_causes_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "FK_eki_causes_parent" TO "FK_work_order_causes_parent"`,
    );
    await q.query(
      `ALTER INDEX workforce."IDX_eki_causes_parent_active_code" RENAME TO "IDX_work_order_causes_parent_active_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.eki_root_causes RENAME TO work_order_root_causes`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "PK_eki_root_causes" TO "PK_work_order_root_causes"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "UQ_eki_root_causes_code" TO "UQ_work_order_root_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "CHK_eki_root_causes_code" TO "CHK_work_order_root_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "CHK_eki_root_causes_name" TO "CHK_work_order_root_causes_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "FK_eki_root_causes_parent" TO "FK_work_order_root_causes_parent"`,
    );
    await q.query(
      `ALTER INDEX workforce."IDX_eki_root_causes_parent_active_code" RENAME TO "IDX_work_order_root_causes_parent_active_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.eki_resolutions RENAME TO work_order_resolutions`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "PK_eki_resolutions" TO "PK_work_order_resolutions"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "UQ_eki_resolutions_code" TO "UQ_work_order_resolutions_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "CHK_eki_resolutions_code" TO "CHK_work_order_resolutions_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "CHK_eki_resolutions_name" TO "CHK_work_order_resolutions_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "FK_eki_resolutions_parent" TO "FK_work_order_resolutions_parent"`,
    );
    await q.query(
      `ALTER INDEX workforce."IDX_eki_resolutions_parent_active_code" RENAME TO "IDX_work_order_resolutions_parent_active_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.failure_code_catalog RENAME TO catalog_filter`,
    );
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME CONSTRAINT "PK_failure_code_catalog" TO "PK_catalog_filter"`,
    );
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME CONSTRAINT "CHK_failure_code_catalog_singleton" TO "CHK_catalog_filter_singleton"`,
    );
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME CONSTRAINT "CHK_failure_code_catalog_revision" TO "CHK_catalog_filter_revision"`,
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME CONSTRAINT "PK_catalog_filter" TO "PK_failure_code_catalog"`,
    );
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME CONSTRAINT "CHK_catalog_filter_singleton" TO "CHK_failure_code_catalog_singleton"`,
    );
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME CONSTRAINT "CHK_catalog_filter_revision" TO "CHK_failure_code_catalog_revision"`,
    );
    await q.query(
      `ALTER TABLE workforce.catalog_filter RENAME TO failure_code_catalog`,
    );
    await q.query(
      `ALTER INDEX workforce."IDX_work_order_resolutions_parent_active_code" RENAME TO "IDX_eki_resolutions_parent_active_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "PK_work_order_resolutions" TO "PK_eki_resolutions"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "UQ_work_order_resolutions_code" TO "UQ_eki_resolutions_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "CHK_work_order_resolutions_code" TO "CHK_eki_resolutions_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "CHK_work_order_resolutions_name" TO "CHK_eki_resolutions_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME CONSTRAINT "FK_work_order_resolutions_parent" TO "FK_eki_resolutions_parent"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_resolutions RENAME TO eki_resolutions`,
    );
    await q.query(
      `ALTER INDEX workforce."IDX_work_order_root_causes_parent_active_code" RENAME TO "IDX_eki_root_causes_parent_active_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "PK_work_order_root_causes" TO "PK_eki_root_causes"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "UQ_work_order_root_causes_code" TO "UQ_eki_root_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "CHK_work_order_root_causes_code" TO "CHK_eki_root_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "CHK_work_order_root_causes_name" TO "CHK_eki_root_causes_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME CONSTRAINT "FK_work_order_root_causes_parent" TO "FK_eki_root_causes_parent"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_root_causes RENAME TO eki_root_causes`,
    );
    await q.query(
      `ALTER INDEX workforce."IDX_work_order_causes_parent_active_code" RENAME TO "IDX_eki_causes_parent_active_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "PK_work_order_causes" TO "PK_eki_causes"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "UQ_work_order_causes_code" TO "UQ_eki_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "CHK_work_order_causes_code" TO "CHK_eki_causes_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "CHK_work_order_causes_name" TO "CHK_eki_causes_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME CONSTRAINT "FK_work_order_causes_parent" TO "FK_eki_causes_parent"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_causes RENAME TO eki_causes`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "PK_work_order_reasons" TO "PK_eki_reasons"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "UQ_work_order_reasons_code" TO "UQ_eki_reasons_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "CHK_work_order_reasons_code" TO "CHK_eki_reasons_code"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME CONSTRAINT "CHK_work_order_reasons_name" TO "CHK_eki_reasons_name"`,
    );
    await q.query(
      `ALTER TABLE workforce.work_order_reasons RENAME TO eki_reasons`,
    );
  }
}
