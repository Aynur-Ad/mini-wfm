import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateWorkOrderMaterial1797240600000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE workforce.work_order_material(work_order_id integer REFERENCES workforce.work_order(id) ON DELETE CASCADE,material_id integer REFERENCES workforce.material(id) ON DELETE RESTRICT,quantity numeric(14,2) NOT NULL CHECK(quantity>0),PRIMARY KEY(work_order_id,material_id));ALTER TABLE workforce.work_order ADD COLUMN material_version integer NOT NULL DEFAULT 1;CREATE INDEX ON workforce.work_order_material(material_id);`,
    );
  }
  async down(q: QueryRunner) {
    await q.query(
      'DROP TABLE workforce.work_order_material;ALTER TABLE workforce.work_order DROP COLUMN material_version',
    );
  }
}
