import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateWorkOrderAttachment1797240100000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE workforce.work_order_attachment (
 id SERIAL PRIMARY KEY,work_order_id integer NOT NULL REFERENCES workforce.work_order(id) ON DELETE RESTRICT,
 uploaded_by_id integer NOT NULL REFERENCES workforce.account(id) ON DELETE RESTRICT,
 original_name varchar(255) NOT NULL,stored_name uuid NOT NULL UNIQUE,
 mime_type varchar(50) NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','application/pdf')),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 1 AND 5242880),created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await q.query(
      'CREATE INDEX "IDX_work_order_attachment_order" ON workforce.work_order_attachment(work_order_id)',
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE workforce.work_order_attachment');
  }
}
