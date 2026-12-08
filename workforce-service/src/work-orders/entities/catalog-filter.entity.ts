import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import {
  WorkOrderReason,
  WorkOrderCause,
  WorkOrderRootCause,
  WorkOrderResolution,
} from './work-order-codes.entity.js';
@Entity({ schema: 'workforce', name: 'catalog_filter' })
@Check(
  'CHK_catalog_filter_prefix',
  '("cause_id" IS NOT NULL OR ("root_cause_id" IS NULL AND "resolution_id" IS NULL)) AND ("root_cause_id" IS NOT NULL OR "resolution_id" IS NULL)',
)
@Unique('UQ_catalog_filter_chain', [
  'reasonId',
  'causeId',
  'rootCauseId',
  'resolutionId',
])
@Index('IDX_catalog_filter_active_prefix', [
  'reasonId',
  'causeId',
  'rootCauseId',
  'isActive',
])
export class CatalogFilter {
  @PrimaryGeneratedColumn('identity', {
    type: 'int',
    primaryKeyConstraintName: 'PK_catalog_filter',
  })
  id: number;
  @Column({ type: 'int' }) reasonId: number;
  @Column({ type: 'int', nullable: true }) causeId: number | null;
  @Column({ type: 'int', nullable: true }) rootCauseId: number | null;
  @Column({ type: 'int', nullable: true }) resolutionId: number | null;
  @Column({ type: 'boolean', default: true }) isActive: boolean;
  @UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt: Date;
  @Column({ type: 'varchar', length: 50, nullable: true }) updatedBy:
    string | null;
  @ManyToOne(() => WorkOrderReason, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'reason_id',
    foreignKeyConstraintName: 'FK_catalog_filter_reason',
  })
  reason: WorkOrderReason;
  @ManyToOne(() => WorkOrderCause, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'cause_id',
    foreignKeyConstraintName: 'FK_catalog_filter_cause',
  })
  cause: WorkOrderCause | null;
  @ManyToOne(() => WorkOrderRootCause, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'root_cause_id',
    foreignKeyConstraintName: 'FK_catalog_filter_root',
  })
  rootCause: WorkOrderRootCause | null;
  @ManyToOne(() => WorkOrderResolution, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'resolution_id',
    foreignKeyConstraintName: 'FK_catalog_filter_resolution',
  })
  resolution: WorkOrderResolution | null;
}
