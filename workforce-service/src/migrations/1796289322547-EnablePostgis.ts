import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnablePostgis1796289322547 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA public',
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Paylaşılan PostGIS eklentisi geri almada kaldırılmaz.
  }
}