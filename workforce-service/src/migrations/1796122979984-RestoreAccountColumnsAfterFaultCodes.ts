import type { MigrationInterface, QueryRunner } from 'typeorm';
// Compatibility repair: keep the recorded migration identity. Recovery columns
// were present only in some developer databases, not in the committed baseline.
export class RestoreAccountColumnsAfterFaultCodes1796122979984 implements MigrationInterface {
  name = 'RestoreAccountColumnsAfterFaultCodes1796122979984';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "recovery_email" character varying(254)`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "password_reset_hash" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "password_reset_expires_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "session_version" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "recovery_phone" character varying(16)`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "phone_verified_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "phone_code_hash" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "phone_code_expires_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "phone_code_attempts" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ADD COLUMN IF NOT EXISTS "password_reset_channel" character varying(5)`,
    );
    await queryRunner.query(
      `ALTER TYPE "workforce"."account_role_enum" RENAME TO "account_role_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "workforce"."account_role_enum" AS ENUM('ADMIN','PLANNER','VIEWER')`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ALTER COLUMN "role" TYPE "workforce"."account_role_enum" USING "role"::"text"::"workforce"."account_role_enum"`,
    );
    await queryRunner.query(`DROP TYPE "workforce"."account_role_enum_old"`);
    await queryRunner.query(
      `ALTER TYPE "workforce"."work_order_priority_enum" RENAME TO "work_order_priority_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "workforce"."work_order_priority_enum" AS ENUM('LOW','MEDIUM','HIGH','URGENT')`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "priority" TYPE "workforce"."work_order_priority_enum" USING "priority"::"text"::"workforce"."work_order_priority_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "priority" SET DEFAULT 'MEDIUM'`,
    );
    await queryRunner.query(
      `DROP TYPE "workforce"."work_order_priority_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TYPE "workforce"."work_order_status_enum" RENAME TO "work_order_status_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "workforce"."work_order_status_enum" AS ENUM('OPEN','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED')`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "status" TYPE "workforce"."work_order_status_enum" USING "status"::"text"::"workforce"."work_order_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "status" SET DEFAULT 'OPEN'`,
    );
    await queryRunner.query(
      `DROP TYPE "workforce"."work_order_status_enum_old"`,
    );
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "workforce"."work_order_status_enum_old" AS ENUM('OPEN','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED')`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "status" TYPE "workforce"."work_order_status_enum_old" USING "status"::"text"::"workforce"."work_order_status_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "status" SET DEFAULT 'OPEN'`,
    );
    await queryRunner.query(`DROP TYPE "workforce"."work_order_status_enum"`);
    await queryRunner.query(
      `ALTER TYPE "workforce"."work_order_status_enum_old" RENAME TO "work_order_status_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "workforce"."work_order_priority_enum_old" AS ENUM('LOW','MEDIUM','HIGH','URGENT')`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "priority" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "priority" TYPE "workforce"."work_order_priority_enum_old" USING "priority"::"text"::"workforce"."work_order_priority_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" ALTER COLUMN "priority" SET DEFAULT 'MEDIUM'`,
    );
    await queryRunner.query(`DROP TYPE "workforce"."work_order_priority_enum"`);
    await queryRunner.query(
      `ALTER TYPE "workforce"."work_order_priority_enum_old" RENAME TO "work_order_priority_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "workforce"."account_role_enum_old" AS ENUM('ADMIN','PLANNER','VIEWER')`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" ALTER COLUMN "role" TYPE "workforce"."account_role_enum_old" USING "role"::"text"::"workforce"."account_role_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "workforce"."account_role_enum"`);
    await queryRunner.query(
      `ALTER TYPE "workforce"."account_role_enum_old" RENAME TO "account_role_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "password_reset_channel"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "phone_code_attempts"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "phone_code_expires_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "phone_code_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "phone_verified_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "recovery_phone"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "session_version"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "password_reset_expires_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "password_reset_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."account" DROP COLUMN IF EXISTS "recovery_email"`,
    );
  }
}
