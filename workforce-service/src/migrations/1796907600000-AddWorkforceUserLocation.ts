import type { MigrationInterface, QueryRunner } from 'typeorm';
export class AddWorkforceUserLocation1796907600000 implements MigrationInterface {
  name = 'AddWorkforceUserLocation1796907600000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE workforce.workforce_user_location (
      workforce_user_id int PRIMARY KEY,
      location geography(Point,4326) NOT NULL,
      recorded_at timestamptz NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "FK_workforce_user_location_user" FOREIGN KEY (workforce_user_id) REFERENCES workforce.workforce_user(id) ON DELETE CASCADE
    )`);
    await q.query(
      'CREATE INDEX "IDX_workforce_user_location_location" ON workforce.workforce_user_location USING GIST(location)',
    );
    await q.query(
      'CREATE INDEX "IDX_workforce_user_location_recorded_at" ON workforce.workforce_user_location(recorded_at)',
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE workforce.workforce_user_location');
  }
}
