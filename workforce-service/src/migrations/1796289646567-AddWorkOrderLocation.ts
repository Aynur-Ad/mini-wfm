import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWorkOrderLocation1796289646567 implements MigrationInterface {
  name = 'AddWorkOrderLocation1796289646567';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order"
       ADD "location" geography(Point,4326)`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order"
       ADD "address" character varying(300)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_work_order_location"
       ON "workforce"."work_order" USING gist ("location")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "workforce"."IDX_work_order_location"`);
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" DROP COLUMN "address"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workforce"."work_order" DROP COLUMN "location"`,
    );
  }
}