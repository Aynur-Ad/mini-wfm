import type { MigrationInterface, QueryRunner } from 'typeorm';
export class AddAccountNotifications1796976000000 implements MigrationInterface {
  name = 'AddAccountNotifications1796976000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE notification.notification ALTER COLUMN workforce_user_id DROP NOT NULL,
   ADD COLUMN account_id int, ADD COLUMN read_at timestamptz, ADD COLUMN entity_type varchar(40), ADD COLUMN entity_id int,
   ADD CONSTRAINT "CHK_notification_recipient" CHECK ((workforce_user_id IS NOT NULL)::int+(account_id IS NOT NULL)::int=1),
   ADD CONSTRAINT "UQ_notification_event_account" UNIQUE(event_id,account_id)`);
    await q.query(
      'CREATE INDEX "IDX_notification_account_read" ON notification.notification(account_id,read_at)',
    );
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(
      'DELETE FROM notification.notification WHERE account_id IS NOT NULL',
    );
    await q.query('DROP INDEX notification."IDX_notification_account_read"');
    await q.query(
      'ALTER TABLE notification.notification DROP CONSTRAINT "CHK_notification_recipient", DROP CONSTRAINT "UQ_notification_event_account", DROP COLUMN account_id, DROP COLUMN read_at, DROP COLUMN entity_type, DROP COLUMN entity_id, ALTER COLUMN workforce_user_id SET NOT NULL',
    );
  }
}
