import {
  Check,
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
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
@Entity({ schema: 'workforce', name: 'reason_code' })
@Check('CHK_reason_code_code', `"code" ~ '^ARZ-[A-Z0-9]{2}$'`)
@Check('CHK_reason_code_name', 'length(btrim("name")) > 0')
@Unique('UQ_reason_code_code', ['code'])
@Index('UQ_reason_code_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_reason_code_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderReason extends FailureCodeRecord {
  @PrimaryGeneratedColumn('identity', {
    type: 'int',
    primaryKeyConstraintName: 'PK_reason_code',
  })
  id: number;
}
@Entity({ schema: 'workforce', name: 'cause_code' })
@Check('CHK_cause_code_code', `"code" ~ '^SBP-[A-Z0-9]{2}$'`)
@Check('CHK_cause_code_name', 'length(btrim("name")) > 0')
@Unique('UQ_cause_code_code', ['code'])
@Index('UQ_cause_code_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_cause_code_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderCause extends FailureCodeRecord {
  @PrimaryGeneratedColumn('identity', {
    type: 'int',
    primaryKeyConstraintName: 'PK_cause_code',
  })
  id: number;
}
@Entity({ schema: 'workforce', name: 'root_cause_code' })
@Check('CHK_root_cause_code_code', `"code" ~ '^KNK-[A-Z0-9]{2}$'`)
@Check('CHK_root_cause_code_name', 'length(btrim("name")) > 0')
@Unique('UQ_root_cause_code_code', ['code'])
@Index('UQ_root_cause_code_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_root_cause_code_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderRootCause extends FailureCodeRecord {
  @PrimaryGeneratedColumn('identity', {
    type: 'int',
    primaryKeyConstraintName: 'PK_root_cause_code',
  })
  id: number;
}
@Entity({ schema: 'workforce', name: 'solution_code' })
@Check('CHK_solution_code_code', `"code" ~ '^CZM-[A-Z0-9]{2}$'`)
@Check('CHK_solution_code_name', 'length(btrim("name")) > 0')
@Unique('UQ_solution_code_code', ['code'])
@Index('UQ_solution_code_active_mapping_code', ['mappingCode'], {
  unique: true,
  where: '"is_active" = true AND "mapping_code" IS NOT NULL',
})
@Check(
  'CHK_solution_code_mapping_normalized',
  `"mapping_code" IS NULL OR ("mapping_code" <> '' AND "mapping_code"=upper(btrim("mapping_code")))`,
)
export class WorkOrderResolution extends FailureCodeRecord {
  @PrimaryGeneratedColumn('identity', {
    type: 'int',
    primaryKeyConstraintName: 'PK_solution_code',
  })
  id: number;
}
