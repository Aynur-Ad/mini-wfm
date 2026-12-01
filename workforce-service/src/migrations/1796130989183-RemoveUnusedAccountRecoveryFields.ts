import { MigrationInterface, QueryRunner } from "typeorm";

export class RemoveUnusedAccountRecoveryFields1796130989183 implements MigrationInterface {
    name = 'RemoveUnusedAccountRecoveryFields1796130989183'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "recovery_email"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "password_reset_hash"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "password_reset_expires_at"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "session_version"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "recovery_phone"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "phone_verified_at"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "phone_code_hash"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "phone_code_expires_at"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "phone_code_attempts"`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" DROP COLUMN "password_reset_channel"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "password_reset_channel" character varying(5)`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "phone_code_attempts" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "phone_code_expires_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "phone_code_hash" character varying(64)`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "phone_verified_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "recovery_phone" character varying(16)`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "session_version" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "password_reset_expires_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "password_reset_hash" character varying(64)`);
        await queryRunner.query(`ALTER TABLE "workforce"."account" ADD "recovery_email" character varying(254)`);
    }

}
