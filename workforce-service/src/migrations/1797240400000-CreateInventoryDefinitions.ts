import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CreateInventoryDefinitions1797240400000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE workforce.warehouse(id serial PRIMARY KEY,code varchar(40) NOT NULL UNIQUE,name varchar(160) NOT NULL,type varchar(16) NOT NULL CHECK(type IN ('CENTRAL','REGIONAL','VEHICLE')),location geography(Point,4326),team_id integer UNIQUE REFERENCES workforce.team(id) ON DELETE RESTRICT,active boolean NOT NULL DEFAULT true,version integer NOT NULL DEFAULT 1,CHECK((type='VEHICLE' AND team_id IS NOT NULL) OR (type<>'VEHICLE' AND team_id IS NULL AND location IS NOT NULL)));CREATE TABLE workforce.warehouse_link(from_warehouse_id integer REFERENCES workforce.warehouse(id) ON DELETE CASCADE,to_warehouse_id integer REFERENCES workforce.warehouse(id) ON DELETE CASCADE,transfer_hours numeric(4,2) NOT NULL CHECK(transfer_hours BETWEEN 0.5 AND 72),PRIMARY KEY(from_warehouse_id,to_warehouse_id),CHECK(from_warehouse_id<>to_warehouse_id));CREATE TABLE workforce.material(id serial PRIMARY KEY,code varchar(40) NOT NULL UNIQUE,name varchar(160) NOT NULL,unit varchar(8) NOT NULL CHECK(unit IN ('PIECE','METER','KG')),is_kit boolean NOT NULL DEFAULT false,active boolean NOT NULL DEFAULT true,version integer NOT NULL DEFAULT 1);CREATE TABLE workforce.material_component(kit_id integer REFERENCES workforce.material(id) ON DELETE CASCADE,component_id integer REFERENCES workforce.material(id) ON DELETE RESTRICT,quantity numeric(14,2) NOT NULL CHECK(quantity>0),PRIMARY KEY(kit_id,component_id),CHECK(kit_id<>component_id));CREATE INDEX ON workforce.material_component(component_id);CREATE TABLE workforce.material_substitute(material_id integer REFERENCES workforce.material(id) ON DELETE CASCADE,substitute_id integer REFERENCES workforce.material(id) ON DELETE CASCADE,PRIMARY KEY(material_id,substitute_id),CHECK(material_id<>substitute_id));`,
    );
  }
  async down(q: QueryRunner) {
    await q.query(
      'DROP TABLE workforce.material_substitute,workforce.material_component,workforce.material,workforce.warehouse_link,workforce.warehouse',
    );
  }
}
