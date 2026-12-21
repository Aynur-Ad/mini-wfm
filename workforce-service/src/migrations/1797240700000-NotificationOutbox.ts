import type { MigrationInterface, QueryRunner } from 'typeorm';
export class NotificationOutbox1797240700000 implements MigrationInterface {
  async up(r: QueryRunner) {
    await r.query(`CREATE TABLE workforce.notification_outbox(
 event_id uuid PRIMARY KEY, topic text NOT NULL,payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 available_at timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 0,
 lease uuid, CHECK(payload ? 'eventId' AND payload->>'eventId'=event_id::text))`);
    await r.query(
      'CREATE INDEX notification_outbox_due ON workforce.notification_outbox(available_at,created_at)',
    );
  }
  async down(r: QueryRunner) {
    await r.query(
      'LOCK TABLE workforce.notification_outbox IN ACCESS EXCLUSIVE MODE',
    );
    const rows = (await r.query(
      'SELECT 1 FROM workforce.notification_outbox LIMIT 1',
    )) as unknown[];
    if (rows.length)
      throw new Error('Gönderilmemiş bildirimler varken outbox kaldırılamaz');
    await r.query('DROP TABLE workforce.notification_outbox');
  }
}
