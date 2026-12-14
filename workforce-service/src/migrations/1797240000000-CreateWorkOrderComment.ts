import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateWorkOrderComment1797240000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE workforce.work_order_comment (
 id SERIAL PRIMARY KEY, work_order_id integer NOT NULL REFERENCES workforce.work_order(id) ON DELETE CASCADE,
 author_id integer NOT NULL REFERENCES workforce.account(id) ON DELETE RESTRICT,
 body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await q.query(
      'CREATE INDEX "IDX_work_order_comment_order_time" ON workforce.work_order_comment(work_order_id,created_at,id)',
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE workforce.work_order_comment');
  }
}