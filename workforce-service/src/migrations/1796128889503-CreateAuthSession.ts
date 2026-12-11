import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAuthSession1796128889503 implements MigrationInterface {
    name = 'CreateAuthSession1796128889503'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "workforce"."auth_session" ("session_id" character varying(32) NOT NULL, "token_hash" character varying(64) NOT NULL, "account_id" integer NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_auth_session" PRIMARY KEY ("session_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_auth_session_account_id" ON "workforce"."auth_session"  ("account_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_auth_session_expires_at" ON "workforce"."auth_session"  ("expires_at") `);
        await queryRunner.query(`ALTER TABLE "workforce"."auth_session" ADD CONSTRAINT "FK_auth_session_account" FOREIGN KEY ("account_id") REFERENCES "workforce"."account"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workforce"."auth_session" DROP CONSTRAINT "FK_auth_session_account"`);
        await queryRunner.query(`DROP INDEX "workforce"."IDX_auth_session_expires_at"`);
        await queryRunner.query(`DROP INDEX "workforce"."IDX_auth_session_account_id"`);
        await queryRunner.query(`DROP TABLE "workforce"."auth_session"`);
    }

}
