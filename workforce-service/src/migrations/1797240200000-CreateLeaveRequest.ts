import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateLeaveRequest1797240200000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TYPE workforce.leave_type AS ENUM('ANNUAL','SICK','UNPAID','OTHER')`,
    );
    await q.query(
      `CREATE TYPE workforce.leave_status AS ENUM('PENDING','APPROVED','REJECTED','CANCELLED','EXPIRED')`,
    );
    await q.query(
      `CREATE TABLE workforce.leave_request(id serial PRIMARY KEY,workforce_user_id integer NOT NULL REFERENCES workforce.workforce_user(id),type workforce.leave_type NOT NULL,start_date date NOT NULL,end_date date NOT NULL,workdays numeric(4,1) NOT NULL CHECK(workdays>0),reason varchar(500),status workforce.leave_status NOT NULL DEFAULT 'PENDING',created_by_id integer NOT NULL REFERENCES workforce.account(id),decided_by_id integer REFERENCES workforce.account(id),decided_at timestamptz,decision_note varchar(500),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),CHECK(end_date>=start_date AND end_date-start_date<=30))`,
    );
    await q.query(
      `CREATE INDEX "IDX_leave_person_dates" ON workforce.leave_request(workforce_user_id,start_date,end_date) WHERE status IN ('PENDING','APPROVED')`,
    );
    await q.query(
      'CREATE INDEX "IDX_leave_expiration" ON workforce.leave_request(status,start_date)',
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE workforce.leave_request');
    await q.query('DROP TYPE workforce.leave_status');
    await q.query('DROP TYPE workforce.leave_type');
  }
}
