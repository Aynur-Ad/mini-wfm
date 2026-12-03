import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
abstract class FailureCodeRecord {
  @Column({ type: 'varchar', length: 100, nullable: true }) mappingCode:
    string | null;
  @UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt: Date;
  @Column({ type: 'varchar', length: 50, nullable: true }) updatedBy:
    string | null;
  @Column({ type: 'varchar', length: 6 }) code: string;
  @Column({ type: 'varchar', length: 240 }) name: string;
  @Column({ type: 'varchar', length: 240 }) nameEn: string;
  @Column({ type: 'boolean', default: true }) isActive: boolean;
}
@Entity({ schema: 'workforce', name: 'work_order_reasons' })
@Check(
  'CHK_work_order_reasons_code',
  `"code" ~ '^ARZ-[A-Z0-9]{2}$' AND "id" = "code"`,
)
@Check('CHK_work_order_reasons_name', 'length(btrim("name")) > 0')
@Unique('UQ_work_order_reasons_code', ['code'])
@Index('UQ_work_order_reasons_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_work_order_reasons_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderReason extends FailureCodeRecord {
  @PrimaryColumn({
    type: 'varchar',
    length: 6,
    primaryKeyConstraintName: 'PK_work_order_reasons',
  })
  id: string;
}
@Entity({ schema: 'workforce', name: 'work_order_causes' })
@Check(
  'CHK_work_order_causes_code',
  `"code" ~ '^SBP-[A-Z0-9]{2}$' AND "id" = "code"`,
)
@Check('CHK_work_order_causes_name', 'length(btrim("name")) > 0')
@Index('IDX_work_order_causes_parent_active_code', [
  'reasonId',
  'isActive',
  'code',
])
@Unique('UQ_work_order_causes_code', ['code'])
@Index('UQ_work_order_causes_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_work_order_causes_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderCause extends FailureCodeRecord {
  @PrimaryColumn({
    type: 'varchar',
    length: 6,
    primaryKeyConstraintName: 'PK_work_order_causes',
  })
  id: string;
  @Column({ type: 'varchar', length: 6 }) reasonId: string;
  @ManyToOne(() => WorkOrderReason, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({
    name: 'reason_id',
    foreignKeyConstraintName: 'FK_work_order_causes_parent',
  })
  parent: WorkOrderReason;
}
@Entity({ schema: 'workforce', name: 'work_order_root_causes' })
@Check(
  'CHK_work_order_root_causes_code',
  `"code" ~ '^KNK-[A-Z0-9]{2}$' AND "id" = "code"`,
)
@Check('CHK_work_order_root_causes_name', 'length(btrim("name")) > 0')
@Index('IDX_work_order_root_causes_parent_active_code', [
  'causeId',
  'isActive',
  'code',
])
@Unique('UQ_work_order_root_causes_code', ['code'])
@Index('UQ_work_order_root_causes_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_work_order_root_causes_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderRootCause extends FailureCodeRecord {
  @PrimaryColumn({
    type: 'varchar',
    length: 6,
    primaryKeyConstraintName: 'PK_work_order_root_causes',
  })
  id: string;
  @Column({ type: 'varchar', length: 6 }) causeId: string;
  @ManyToOne(() => WorkOrderCause, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({
    name: 'cause_id',
    foreignKeyConstraintName: 'FK_work_order_root_causes_parent',
  })
  parent: WorkOrderCause;
}
@Entity({ schema: 'workforce', name: 'work_order_resolutions' })
@Check(
  'CHK_work_order_resolutions_code',
  `"code" ~ '^CZM-[A-Z0-9]{2}$' AND "id" = "code"`,
)
@Check('CHK_work_order_resolutions_name', 'length(btrim("name")) > 0')
@Index('IDX_work_order_resolutions_parent_active_code', [
  'rootCauseId',
  'isActive',
  'code',
])
@Unique('UQ_work_order_resolutions_code', ['code'])
@Index('UQ_work_order_resolutions_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_work_order_resolutions_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderResolution extends FailureCodeRecord {
  @PrimaryColumn({
    type: 'varchar',
    length: 6,
    primaryKeyConstraintName: 'PK_work_order_resolutions',
  })
  id: string;
  @Column({ type: 'varchar', length: 6 }) rootCauseId: string;
  @ManyToOne(() => WorkOrderRootCause, {
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({
    name: 'root_cause_id',
    foreignKeyConstraintName: 'FK_work_order_resolutions_parent',
  })
  parent: WorkOrderRootCause;
}
