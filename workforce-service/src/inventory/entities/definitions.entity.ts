import { Entity, Column, PrimaryGeneratedColumn, PrimaryColumn } from 'typeorm';
@Entity({ schema: 'workforce', name: 'warehouse' })
export class Warehouse {
  @PrimaryGeneratedColumn({ type: 'integer' }) id: number;
  @Column({ type: 'varchar', unique: true, length: 40 }) code: string;
  @Column({ type: 'varchar', length: 160 }) name: string;
  @Column({ type: 'varchar', length: 16 }) type: string;
  @Column({
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    nullable: true,
  })
  location: { type: 'Point'; coordinates: number[] } | null;
  @Column({ name: 'team_id', type: 'int', nullable: true, unique: true })
  teamId: number | null;
  @Column({ type: 'boolean', default: true }) active: boolean;
  @Column({ type: 'integer', default: 1 }) version: number;
}
@Entity({ schema: 'workforce', name: 'warehouse_link' })
export class WarehouseLink {
  @PrimaryColumn({ type: 'integer', name: 'from_warehouse_id' })
  fromWarehouseId: number;
  @PrimaryColumn({ type: 'integer', name: 'to_warehouse_id' })
  toWarehouseId: number;
  @Column({ name: 'transfer_hours', type: 'numeric', precision: 4, scale: 2 })
  transferHours: string;
}
@Entity({ schema: 'workforce', name: 'material' })
export class Material {
  @PrimaryGeneratedColumn({ type: 'integer' }) id: number;
  @Column({ type: 'varchar', unique: true, length: 40 }) code: string;
  @Column({ type: 'varchar', length: 160 }) name: string;
  @Column({ type: 'varchar', length: 8 }) unit: string;
  @Column({ name: 'is_kit', type: 'boolean', default: false }) isKit: boolean;
  @Column({ type: 'boolean', default: true }) active: boolean;
  @Column({ type: 'integer', default: 1 }) version: number;
}
@Entity({ schema: 'workforce', name: 'material_component' })
export class MaterialComponent {
  @PrimaryColumn({ type: 'integer', name: 'kit_id' }) kitId: number;
  @PrimaryColumn({ type: 'integer', name: 'component_id' }) componentId: number;
  @Column({ type: 'numeric', precision: 14, scale: 2 }) quantity: string;
}
@Entity({ schema: 'workforce', name: 'material_substitute' })
export class MaterialSubstitute {
  @PrimaryColumn({ type: 'integer', name: 'material_id' }) materialId: number;
  @PrimaryColumn({ type: 'integer', name: 'substitute_id' })
  substituteId: number;
}
